import { Fragment, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import type { Channel, ConnectUser } from "@/types/connect";

// Message text is plain text with light formatting, like Slack:
//   *bold*  _italic_  ~strike~  `code`  ```code block```  > quote
// Mentions are stored as tokens: <@userId>, <!channel>, <!here>. Links are made clickable.

export type UserMap = Map<string, ConnectUser>;

const MENTION = /<@([0-9a-f-]{36})>/g;

/** Text without markup, for notifications and previews. */
export function plainText(body: string, users?: UserMap) {
  return body
    .replace(MENTION, (_, id) => `@${users?.get(id)?.name ?? "someone"}`)
    .replace(/<!(channel|here)>/g, "@$1")
    .replace(/```/g, "")
    .replace(/[*_~`]/g, "");
}

const INLINE =
  /(`[^`\n]+`)|(<@[0-9a-f-]{36}>)|(<!(?:channel|here)>)|(https?:\/\/[^\s<>()]+[^\s<>().,!?:;'"])|(\*[^*\n]+\*)|(_[^_\n]+_)|(~[^~\n]+~)/g;

function inline(text: string, users: UserMap, meId: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const match of text.matchAll(INLINE)) {
    const [token, code, mention, everyone, url, bold, italic, strike] = match;
    const at = match.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    const key = `${keyBase}-${i++}`;
    if (code) {
      out.push(
        <code key={key} className="rounded bg-surface px-1 py-0.5 font-mono text-[0.85em] text-[#c2185b]">
          {code.slice(1, -1)}
        </code>,
      );
    } else if (mention) {
      const id = mention.slice(2, -1);
      const name = users.get(id)?.name ?? "unknown";
      out.push(
        <span
          key={key}
          className={cn(
            "rounded px-0.5 font-medium",
            id === meId ? "bg-amber-100 text-amber-900" : "bg-brand-blue-soft text-[#2f68c0]",
          )}
        >
          @{name}
        </span>,
      );
    } else if (everyone) {
      out.push(
        <span key={key} className="rounded bg-amber-100 px-0.5 font-medium text-amber-900">
          @{everyone.slice(2, -1)}
        </span>,
      );
    } else if (url) {
      out.push(
        <a key={key} href={url} target="_blank" rel="noopener noreferrer" className="break-all text-[#2f68c0] underline-offset-2 hover:underline">
          {url}
        </a>,
      );
    } else if (bold) {
      out.push(<strong key={key}>{inline(bold.slice(1, -1), users, meId, key)}</strong>);
    } else if (italic) {
      out.push(<em key={key}>{inline(italic.slice(1, -1), users, meId, key)}</em>);
    } else if (strike) {
      out.push(<s key={key}>{inline(strike.slice(1, -1), users, meId, key)}</s>);
    } else {
      out.push(token);
    }
    last = at + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Renders a message body with formatting, mentions and links. */
export function MessageBody({ body, users, meId }: { body: string; users: UserMap; meId: string }) {
  const parts = body.split(/```/);
  return (
    <div className="text-sm leading-relaxed wrap-break-word whitespace-pre-wrap text-ink">
      {parts.map((part, pi) =>
        pi % 2 === 1 ? (
          <pre key={pi} className="my-1 overflow-x-auto rounded-lg border border-border bg-surface p-2.5 font-mono text-xs whitespace-pre text-ink">
            {part.replace(/^\n/, "")}
          </pre>
        ) : (
          <Fragment key={pi}>
            {part.split("\n").map((line, li, lines) => {
              const quote = line.startsWith("> ");
              const content = inline(quote ? line.slice(2) : line, users, meId, `${pi}-${li}`);
              return quote ? (
                <span key={li} className="block border-l-4 border-border pl-2 text-ink-muted">
                  {content}
                </span>
              ) : (
                <Fragment key={li}>
                  {content}
                  {li < lines.length - 1 && "\n"}
                </Fragment>
              );
            })}
          </Fragment>
        ),
      )}
    </div>
  );
}

/** "#design", or for a DM the other people's names ("Asha Rao, Ravi"). */
export function channelLabel(channel: Pick<Channel, "kind" | "name" | "memberIds">, users: UserMap, meId: string) {
  if (channel.kind !== "direct") return channel.name ?? "";
  const others = (channel.memberIds ?? []).filter((id) => id !== meId);
  if (!others.length) return `${users.get(meId)?.name ?? "You"} (you)`;
  return others.map((id) => users.get(id)?.name ?? "Former member").join(", ");
}

/** The single other person in a one-to-one DM, if it is one. */
export function dmPartner(channel: Pick<Channel, "kind" | "memberIds">, meId: string) {
  if (channel.kind !== "direct") return null;
  const others = (channel.memberIds ?? []).filter((id) => id !== meId);
  return others.length === 1 ? others[0] : others.length === 0 ? meId : null;
}

const timeFmt = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" });
const shortFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

export const clock = (iso: string) => timeFmt.format(new Date(iso));

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "Today", "Yesterday", "Monday, December 21". */
export function dayLabel(iso: string) {
  const diff = Math.round((startOfDay(new Date()) - startOfDay(new Date(iso))) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return dayFmt.format(new Date(iso));
}

/** "9:42 AM" today, else "Dec 21". */
export function shortWhen(iso: string) {
  return startOfDay(new Date()) === startOfDay(new Date(iso)) ? clock(iso) : shortFmt.format(new Date(iso));
}

export const sameDay = (a: string, b: string) => startOfDay(new Date(a)) === startOfDay(new Date(b));

export function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export const isImage = (type: string) => /^image\/(png|jpe?g|gif|webp)$/i.test(type);

/** Emoji for the picker and quick reactions. */
export const QUICK_REACTIONS = ["👍", "❤️", "😂", "🎉", "👀", "✅"];
export const EMOJI_GROUPS: { label: string; emoji: string[] }[] = [
  { label: "Smileys", emoji: ["😀", "😃", "😄", "😁", "😆", "😅", "🤣", "😂", "🙂", "😉", "😊", "😇", "🥰", "😍", "🤩", "😘", "😋", "😜", "🤪", "🤔", "🤨", "😐", "😑", "😶", "🙄", "😏", "😬", "😌", "😔", "😴", "🤒", "🤯", "🥳", "😎", "🤓", "😕", "😟", "😮", "😲", "😳", "🥺", "😢", "😭", "😱", "😤", "😡", "🤬", "😈", "💀", "🤡", "👻", "🙈"] },
  { label: "People", emoji: ["👍", "👎", "👌", "✌️", "🤞", "🤝", "🙏", "👏", "🙌", "👐", "💪", "👋", "🤙", "👉", "👈", "👆", "👇", "☝️", "✋", "🖐️", "🫡", "🫶", "🧠", "👀", "🙋", "🤷", "🤦", "🧑‍💻", "👩‍💼", "👨‍💼"] },
  { label: "Objects", emoji: ["🎉", "🎊", "🔥", "✨", "⭐", "🌟", "💯", "✅", "❌", "⚠️", "❗", "❓", "💡", "📌", "📎", "📝", "📅", "⏰", "📈", "📉", "💰", "💸", "🧾", "📦", "🚀", "🏆", "🎯", "🛠️", "🔒", "🔑", "☕", "🍕", "🎂", "🌴", "🏠", "🚗", "✈️", "💻", "📱", "🎧"] },
  { label: "Hearts", emoji: ["❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "💔", "💕", "💖", "💗"] },
];

/** Ready-made statuses for the status dialog. */
export const STATUS_PRESETS = [
  { emoji: "📅", text: "In a meeting", hours: 1 },
  { emoji: "🚌", text: "Commuting", hours: 0.5 },
  { emoji: "🤒", text: "Out sick", hours: 24 },
  { emoji: "🌴", text: "On leave", hours: 0 },
  { emoji: "🏡", text: "Working remotely", hours: 0 },
  { emoji: "🎯", text: "Focusing", hours: 2 },
];
