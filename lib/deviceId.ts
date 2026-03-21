export function getDeviceId(): string {
  if (typeof window === "undefined") return "";
  let id = localStorage.getItem("speedspell_device_id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("speedspell_device_id", id);
  }
  return id;
}
