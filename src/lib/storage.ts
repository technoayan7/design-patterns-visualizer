/** localStorage can be blocked; the site must still work, and then forgets things when the page closes. */
export function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function save(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* blocked or full */
  }
}
