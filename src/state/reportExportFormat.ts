// How an export prints a time into an interview: 03:56, the format the Excel codebook and the storyboard use.
export const mmss = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`
