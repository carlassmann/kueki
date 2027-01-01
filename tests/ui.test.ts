import { expect, test } from 'bun:test';
import { Schema } from 'effect';
import { initialModel, Message, Model, SessionAction } from '../src/ui/model';
import { update, updateBlocked } from '../src/ui/update';
import { durationText, relativeTime } from '../src/format';
import { translate } from '../src/intl/standalone';

test('time labels use the translator from this render', () => {
  const t = translate('de');
  expect(durationText(30000, t)).toBe('30 Sekunden');
  expect(relativeTime(Date.now() + 1000, t)).toBe('vor 0 s');
});

test('a dismissed update warning returns when the last audio stream stops', () => {
  let model = initial;
  const send = (event: Message) => {
    model = { ...model, ...update(model, event) };
  };
  send(Message.UpdateAvailable());
  send(Message.AudioChanged({ watch: 0, statuses: { a: 'live', b: 'connecting' } }));
  send(Message.UpdateDismissed());
  send(Message.AudioChanged({ watch: 0, statuses: { b: 'paused' } }));
  expect(model.updateDismissed).toBe(true);
  send(Message.AudioChanged({ watch: 0, statuses: {} }));
  expect(updateBlocked(model.monitor)).toBe(false);
  expect(model.updateDismissed).toBe(false);
});
import { roomInfo } from '../src/sessions';

const session = roomInfo({
  name: 'Phone',
  role: 'baby',
  deviceId: 'phone',
  roomId: 'a'.repeat(64),
  roomName: 'Nursery',
  roomKey: 'x'.repeat(24),
  token: 'private',
});
const location = { pathname: '/app', hash: '', searchStr: '' };
const initial = initialModel({
  session,
  rooms: [session],
  location,
  locale: 'en',
  dim: false,
  installed: false,
});

test('screen navigation and label updates preserve the active monitor without exposing credentials', () => {
  expect(Schema.is(Model)(initial)).toBe(true);
  expect(JSON.stringify(initial)).not.toContain('private');
  const active = { ...initial, ...update(initial, Message.Monitoring({ watch: 0, active: true })) };
  const renamed = { ...session, name: 'Crib' };
  for (const event of [
    Message.Navigated({ location: { ...location, pathname: '/app/activity' } }),
    Message.Navigated({ location: { ...location, pathname: '/app/settings' } }),
    Message.SessionsChanged({ session: renamed, rooms: [renamed] }),
  ])
    expect({ ...active, ...update(active, event) }.monitor).toBe(active.monitor);
});

test('returning to the same device rejects messages from its earlier visit', () => {
  const away = {
    ...initial,
    ...update(initial, Message.SessionsChanged({ session: null, rooms: [session] })),
  };
  const back = { ...away, ...update(away, Message.SessionsChanged({ session, rooms: [session] })) };
  const watch = initial.monitor.watch;
  expect(back.monitor.watch).not.toBe(watch);
  for (const event of [
    Message.Sampled({ watch, level: 1 }),
    Message.RoomError({ watch, error: 'old' }),
    Message.AudioChanged({ watch, statuses: { phone: 'live' } }),
    Message.DeviceActionFailed({ watch, error: 'old' }),
  ])
    expect(update(back, event)).toEqual({});
});

test('Back during a switch still accepts the root command result', () => {
  const room = { ...session, roomId: 'b'.repeat(64), deviceId: 'second' };
  const pending = {
    ...initial,
    ...update(initial, Message.RequestedSession({ action: SessionAction.Activate({ room }) })),
  };
  const back = {
    ...pending,
    ...update(pending, Message.Navigated({ location: { ...location, pathname: '/' } })),
  };
  expect(back.monitor.watch).not.toBe(initial.monitor.watch);
  expect(back.switching).toBe(true);
  const saved = update(
    back,
    Message.SessionSaved({ location, session: room, rooms: [session, room] }),
  );
  expect(saved).toMatchObject({ switching: false, session: room, location });
  expect(update(back, Message.SessionFailed({ error: 'offline' }))).toMatchObject({
    switching: false,
    switchError: 'offline',
  });
});
