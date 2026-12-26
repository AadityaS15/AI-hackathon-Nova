import {
  Phone,
  MessageCircle,
  MessageSquare,
  Mail,
  Globe,
  Video,
  UserCheck,
} from "lucide-react";
import { cn, getChannelMeta } from "@/lib/utils";

export function ChannelIcon({ channel, className }: { channel: string; className?: string }) {
  const cls = cn("h-3.5 w-3.5", className);
  switch (channel) {
    case "CALL":
      return <Phone className={cls} />;
    case "WHATSAPP":
      return <MessageCircle className={cls} />;
    case "SMS":
      return <MessageSquare className={cls} />;
    case "EMAIL":
      return <Mail className={cls} />;
    case "WEB_CHAT":
      return <Globe className={cls} />;
    case "VIDEO":
      return <Video className={cls} />;
    case "WALK_IN":
      return <UserCheck className={cls} />;
    default:
      return <MessageSquare className={cls} />;
  }
}

export function ChannelBadge({ channel }: { channel: string }) {
  const meta = getChannelMeta(channel);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
        meta.color
      )}
    >
      <ChannelIcon channel={channel} className="h-3 w-3" />
      {meta.label}
    </span>
  );
}
