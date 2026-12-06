/** Removes internal references and raw Markdown from customer-facing chat answers. */
export const cleanChatText = (text: string) => text
  .replace(/\*\*/g, "")
  .replace(/\b(?:theo|dựa trên|tham khảo)\s+tài liệu[ \t]+\*?[ \t]*\d{1,3}[ \t]+[^*()\n]+\*?[ \t]*\(trang[ \t]+\d+\)[ \t]*[,;:]?[ \t]*/giu, "")
  .replace(/[ \t]*\([ \t]*\*?[ \t]*\d{1,3}[ \t]+[^()\n]*?trang[ \t]+\d+[ \t]*\*?[ \t]*\)/giu, "")
  .replace(/[ \t]*\(\/[a-z][a-z0-9/_?=&%#-]*\)/giu, "")
  .replace(/^[ \t]*\*+[ \t]*/gm, "")
  .replace(/^[ \t]*#{1,6}[ \t]*/gm, "")
  .replace(/[ \t]+([,.;:!?])/g, "$1")
  .replace(/[ \t]{2,}/g, " ")
  .replace(/\n{3,}/g, "\n\n")
  .replace(/(^|[.!?][ \t]+)(\p{Ll})/gmu, (_match, prefix: string, letter: string) => prefix + letter.toLocaleUpperCase("vi-VN"))
  .trim();
