'use client';
// Hosts all recovery sheets so they can be opened from Home, Training and the workout start.
import { CheckinSheet } from './Sheets';
import { CoreDetail, CoreSheet } from './CoreModule';
import { RecoveryDashboard } from './Dashboard';
import { recBus, useRecBus } from './useRecovery';
import { MySportsSheet, SportCheckinSheet } from '../sports/Sports';

export function RecoveryRoot({ onStart }: { onStart: () => void }) {
  const o = useRecBus();
  const close = () => recBus.close();
  return <>
    <CheckinSheet key={o?.kind === 'checkin' ? 'open' : 'closed'} open={o?.kind === 'checkin'} onClose={close} onDone={o?.kind === 'checkin' ? o.then : undefined} onSkip={o?.kind === 'checkin' && o.then ? () => { close(); onStart(); } : undefined} />
    <RecoveryDashboard open={o?.kind === 'dashboard'} onClose={close} onStart={() => { close(); onStart(); }} />
    <CoreSheet open={o?.kind === 'core'} onClose={close} />
    <CoreDetail id={o?.kind === 'core_ex' ? o.id : null} onClose={() => recBus.open({ kind: 'core' })} />
    <MySportsSheet open={o?.kind === 'sports'} onClose={close} />
    {o?.kind === 'sport_checkin' && <SportCheckinSheet key={o.key} occKey={o.key} onClose={close} />}
  </>;
}
