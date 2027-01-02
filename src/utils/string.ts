export function capitalizeString(str: string) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/** "1,415 points" */
export function formatCount(count: number, noun: string) {
  return `${count.toLocaleString("en-US")} ${noun}${count === 1 ? "" : "s"}`;
}
