// The desktop shell owns a fresh mode-0600 file per utterance. Unlinking
// that file cancels the exact helper without trusting a PID from disk.
import AVFoundation
import Foundation
import Speech

private final class Session {
    let file: FileHandle
    let path: String

    init?(_ path: String) {
        guard URL(fileURLWithPath: path).lastPathComponent.hasPrefix("bloodbot-voice-") else { return nil }
        let fd = open(path, O_RDWR | O_NOFOLLOW | O_NONBLOCK)
        guard fd >= 0 else { return nil }
        var info = stat()
        guard fstat(fd, &info) == 0, info.st_uid == getuid(),
              info.st_nlink == 1, info.st_mode & S_IFMT == S_IFREG,
              info.st_mode & 0o777 == 0o600 else {
            close(fd)
            return nil
        }
        file = FileHandle(fileDescriptor: fd, closeOnDealloc: true)
        self.path = path
    }

    var active: Bool {
        var info = stat()
        return fstat(file.fileDescriptor, &info) == 0 && info.st_nlink == 1
    }

    func wait(until done: () -> Bool, seconds: Double) {
        let start = ProcessInfo.processInfo.systemUptime
        while active && !done() && ProcessInfo.processInfo.systemUptime - start < seconds {
            RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.05))
        }
    }

    func save(_ text: String) throws {
        guard active else { return }
        let data = Data(text.utf8)
        try file.seek(toOffset: 0)
        try file.write(contentsOf: data)
        try file.truncate(atOffset: UInt64(data.count))
    }
}

private final class Reader: NSObject, AVSpeechSynthesizerDelegate {
    private let synth = AVSpeechSynthesizer()
    private var finished = false

    func speak(_ session: Session) throws {
        guard let data = try session.file.read(upToCount: 2000),
              let text = String(data: data, encoding: .utf8), !text.isEmpty else { return }
        try session.file.truncate(atOffset: 0)
        synth.delegate = self
        synth.speak(AVSpeechUtterance(string: text))
        session.wait(until: { self.finished }, seconds: 300)
        synth.stopSpeaking(at: .immediate)
        if session.active { try FileManager.default.removeItem(atPath: session.path) }
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        finished = true
    }
}

private func dictate(_ session: Session) throws {
    SFSpeechRecognizer.requestAuthorization { _ in }
    session.wait(until: { SFSpeechRecognizer.authorizationStatus() != .notDetermined }, seconds: 60)
    guard session.active, SFSpeechRecognizer.authorizationStatus() == .authorized else { exit(2) }
    AVCaptureDevice.requestAccess(for: .audio) { _ in }
    session.wait(until: { AVCaptureDevice.authorizationStatus(for: .audio) != .notDetermined }, seconds: 60)
    guard session.active, AVCaptureDevice.authorizationStatus(for: .audio) == .authorized,
          let recognizer = SFSpeechRecognizer(), recognizer.supportsOnDeviceRecognition,
          recognizer.isAvailable else { exit(3) }

    let engine = AVAudioEngine()
    let request = SFSpeechAudioBufferRecognitionRequest()
    request.requiresOnDeviceRecognition = true
    request.shouldReportPartialResults = true
    let input = engine.inputNode
    let format = input.outputFormat(forBus: 0)
    guard format.channelCount > 0, format.sampleRate > 0 else { exit(4) }
    input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
        request.append(buffer)
    }
    var done = false
    recognizer.queue = .main
    let task = recognizer.recognitionTask(with: request) { result, error in
        if let result {
            do {
                try session.save(result.bestTranscription.formattedString)
            } catch {
                done = true
            }
            if result.isFinal { done = true }
        }
        if error != nil { done = true }
    }
    defer {
        engine.stop()
        input.removeTap(onBus: 0)
        request.endAudio()
        task.cancel()
    }
    engine.prepare()
    try engine.start()
    session.wait(until: { done }, seconds: 25)
}

private func run() throws {
    let args = CommandLine.arguments
    guard args.count == 3, let session = Session(args[2]) else { exit(1) }
    switch args[1] {
    case "--speak": try Reader().speak(session)
    case "--dictate": try dictate(session)
    default: exit(1)
    }
}

do { try run() } catch { exit(5) }
