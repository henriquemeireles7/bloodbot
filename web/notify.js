// Desktop notifications and the app badge.
// The live pulse already carries the latest turns and the Needs You cards, so
// this file only compares each pulse with the last one: no extra requests.
// A finished turn or a new card pops a notification when the window is hidden
// or shows another chat. The badge (dock icon in an installed app, plus a
// "(n)" in the window title everywhere) counts open cards and unseen replies.
(() => {
  const N = { primed: false, turns: new Set(), cards: new Set(), unseen: new Map(), title: document.title, asked: false, last: -1 };
  const ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 192 192'%3E%3Crect width='192' height='192' rx='42' fill='%23dc1f3a'/%3E%3Ctext x='96' y='134' text-anchor='middle' fill='%23ffffff' font-family='sans-serif' font-weight='800' font-size='114'%3EB%3C/text%3E%3C/svg%3E";
  const supported = 'Notification' in window;
  const enabled = () => supported && Notification.permission === 'granted' && localStorage.getItem('bb-notify') !== 'off';
  const away = (threadId) => document.hidden || !document.hasFocus() || (threadId && (S.tab !== 'chat' || S.curThread !== threadId));
  const onScreen = (threadId) => !document.hidden && S.tab === 'chat' && S.curThread === threadId;
  const agentName = (id) => (S.agents || []).find((a) => a.id === id)?.name || id || 'Agent';
  const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

  function pop(title, body, tag, threadId) {
    if (!enabled()) return;
    try {
      const n = new Notification(title, { body: clip(body, 180), tag, icon: ICON, silent: false });
      n.onclick = () => { window.focus(); n.close(); if (threadId) { if (S.tab !== 'chat') go('chat'); openThread(threadId); } };
    } catch { /* some browsers only allow notifications from a service worker */ }
  }

  function setBadge(count) {
    if (count === N.last) return; // pulses every few seconds; touch the title and dock only on change
    N.last = count;
    document.title = count > 0 ? `(${count}) ${N.title}` : N.title;
    if (!('setAppBadge' in navigator)) return;
    (count > 0 ? navigator.setAppBadge(count) : navigator.clearAppBadge()).catch(() => {});
  }

  function onPulse(p) {
    const turns = (p.recent_traces || []).filter((t) => t.kind === 'turn');
    const cards = p.pending_approval_items || [];
    if (!N.primed) {
      turns.forEach((t) => N.turns.add(t.id)); cards.forEach((c) => N.cards.add(c.id));
      N.primed = true; setBadge(p.pending_approvals || 0); return;
    }
    for (const t of turns) {
      if (N.turns.has(t.id)) continue;
      N.turns.add(t.id);
      if (!away(t.thread_id)) continue;
      N.unseen.set(t.id, t.thread_id);
      const failed = t.status !== 'ok';
      pop(`${agentName(t.agent_id)} ${failed ? 'hit a problem' : 'replied'}`, failed ? (t.error_msg || 'The turn failed') : (t.output_preview || 'Done'), 'turn-' + t.id, t.thread_id);
    }
    for (const c of cards) {
      if (N.cards.has(c.id)) continue;
      N.cards.add(c.id);
      if (away(c.thread_id)) pop(`${agentName(c.agent_id)} needs you`, c.title || c.detail || 'A question is waiting', 'card-' + c.id, c.thread_id);
    }
    for (const [id, th] of N.unseen) if (onScreen(th)) N.unseen.delete(id);
    if (N.turns.size > 500) N.turns = new Set(turns.map((t) => t.id));
    setBadge((p.pending_approvals || 0) + N.unseen.size);
  }

  // Ask once, on a click (browsers ignore requests without one).
  function askOnce() {
    if (N.asked || !supported || Notification.permission !== 'default' || localStorage.getItem('bb-notify') === 'off') return;
    N.asked = true;
    Notification.requestPermission().then((r) => { if (r === 'granted') toast('Notifications on: you will hear when an agent replies or needs you'); }).catch(() => {});
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    seen();
  });

  // Opening the chat clears its replies from the badge right away.
  const seen = () => { for (const [id, th] of N.unseen) if (onScreen(th)) N.unseen.delete(id); setBadge((S.approvals ? S.approvals.length : 0) + N.unseen.size); };
  window.bbNotify = { onPulse, askOnce, setBadge, seen };
})();
