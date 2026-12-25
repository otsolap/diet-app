export function safeReturn(value: string) {
  if (
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  ) {
    return null;
  }

  const path = value.split("?")[0]?.split("#")[0] ?? "";
  if (path.split("/").includes("..")) {
    return null;
  }

  if (
    path === "/ingredients" ||
    path.startsWith("/ingredients/") ||
    path === "/saved-ingredients"
  ) {
    return value;
  }

  return null;
}
