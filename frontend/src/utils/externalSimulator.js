export function openExternalSimulator() {
  const win = window.open(
    '/sensor-simulator',
    'smartmine_external_simulator',
    'width=1260,height=860,resizable=yes,scrollbars=yes'
  );
  if (win) {
    win.opener = null;
  } else {
    window.open('/sensor-simulator', '_blank', 'noopener,noreferrer');
  }
}
