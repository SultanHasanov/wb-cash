function fmtTime(minutesFromMidnight) {
  const hours = Math.floor(minutesFromMidnight / 60);
  const minutes = minutesFromMidnight % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function hours(start, end) {
  return Math.round(((end - start) / 60) * 100) / 100;
}

window.T = { fmtTime, hours };
