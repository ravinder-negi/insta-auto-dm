import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bell,
  Bookmark,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Gift,
  Globe,
  GripVertical,
  Heart,
  Home,
  Image as ImageIconLucide,
  Infinity as InfinityIconLucide,
  Info,
  Layers,
  LayoutGrid,
  Link2,
  List,
  Lock,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Mic,
  Monitor,
  Moon,
  MoreHorizontal,
  MoreVertical,
  Palette,
  Paperclip,
  Pause,
  Pencil,
  Phone,
  Play,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Smile,
  Sparkles,
  Star,
  Sun,
  Trash2,
  TrendingUp,
  Upload,
  User,
  Users,
  Video,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";

type IconProps = { className?: string };

function withStroke(Icon: LucideIcon, fill?: "currentColor") {
  return function WrappedIcon({ className }: IconProps) {
    return (
      <Icon
        className={className}
        strokeWidth={1.75}
        fill={fill ?? "none"}
        aria-hidden="true"
      />
    );
  };
}

export const HomeIcon = withStroke(Home);
export const BoltIcon = withStroke(Zap);
export const ClockIcon = withStroke(Clock);
export const EyeIcon = withStroke(Eye);
export const ChartIcon = withStroke(BarChart3);
export const SettingsIcon = withStroke(Settings);
export const PlusIcon = withStroke(Plus);
export const SearchIcon = withStroke(Search);
export const ChevronDownIcon = withStroke(ChevronDown);
export const ArrowLeftIcon = withStroke(ArrowLeft);
export const CheckIcon = withStroke(Check);
export const PauseIcon = withStroke(Pause);
export const PlayIcon = withStroke(Play);
export const TrashIcon = withStroke(Trash2);
export const PencilIcon = withStroke(Pencil);
export const CopyIcon = withStroke(Copy);
export const DotsIcon = withStroke(MoreVertical);
export const BellIcon = withStroke(Bell);
export const SunIcon = withStroke(Sun);
export const MoonIcon = withStroke(Moon);
export const ChatIcon = withStroke(MessageSquare);
export const UsersIcon = withStroke(Users);
export const TrendingIcon = withStroke(TrendingUp);
export const SendIcon = withStroke(Send);
export const LayersIcon = withStroke(Layers);
export const AlertIcon = withStroke(AlertTriangle);
export const CloseIcon = withStroke(X);
export const MenuIcon = withStroke(Menu);
export const GridIcon = withStroke(LayoutGrid);
export const ListIcon = withStroke(List);
export const RefreshIcon = withStroke(RefreshCw);
export const CalendarIcon = withStroke(Calendar);
export const UserIcon = withStroke(User);
export const EmojiIcon = withStroke(Smile);
export const ImageIcon = withStroke(ImageIconLucide);
export const ReceiptIcon = withStroke(Receipt);
export const SignOutIcon = withStroke(LogOut);
export const HeartIcon = withStroke(Heart);
export const ShieldIcon = withStroke(ShieldCheck);
export const InfinityIcon = withStroke(InfinityIconLucide);
export const SparkleIcon = withStroke(Sparkles, "currentColor");
export const PhoneIcon = withStroke(Phone);
export const VideoCameraIcon = withStroke(Video);
export const PaperclipIcon = withStroke(Paperclip);
export const InfoIcon = withStroke(Info);
export const MicIcon = withStroke(Mic);
export const CameraIcon = withStroke(Camera);
export const ArrowRightIcon = withStroke(ArrowRight);
export const MailIcon = withStroke(Mail);
export const LockIcon = withStroke(Lock);
export const DotsHorizontalIcon = withStroke(MoreHorizontal);
export const ShareIcon = withStroke(Send);
export const BookmarkIcon = withStroke(Bookmark);
export const LinkIcon = withStroke(Link2);
export const GlobeIcon = withStroke(Globe);
export const DesktopIcon = withStroke(Monitor);
export const MobileIcon = withStroke(Smartphone);
export const ExternalLinkIcon = withStroke(ExternalLink);
export const GripIcon = withStroke(GripVertical);
export const DocumentIcon = withStroke(FileText);
export const PaletteIcon = withStroke(Palette);
export const DownloadIcon = withStroke(Download);
export const UploadIcon = withStroke(Upload);
export const GiftIcon = withStroke(Gift);
export const ShoppingBagIcon = withStroke(ShoppingBag);
export const StarIcon = withStroke(Star, "currentColor");

/* ------------------------------------------------------------------ */
/* Custom Brand / Social Logos (kept outside lucide-react)            */
/* ------------------------------------------------------------------ */

export function InstagramIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <rect
        x="2.5"
        y="2.5"
        width="19"
        height="19"
        rx="5.5"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <circle cx="12" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="17.3" cy="6.7" r="1.2" fill="currentColor" />
    </svg>
  );
}

export function YoutubeIcon({ className }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="6" width="18" height="12" rx="3.5" />
      <path d="m10.5 9.5 5 2.5-5 2.5v-5z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function LinkedInIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M6.94 8.5v10.5H3.6V8.5zM5.27 3.5a1.94 1.94 0 1 1 0 3.88 1.94 1.94 0 0 1 0-3.88z" />
      <path d="M9.3 8.5h3.2v1.44a3.5 3.5 0 0 1 3.15-1.73c3.37 0 4 2.22 4 5.1V19h-3.34v-5.02c0-1.2-.02-2.74-1.67-2.74s-1.93 1.3-1.93 2.65V19H9.3z" />
    </svg>
  );
}

export function FacebookIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M14.5 8.2h2.3V5.1h-2.5c-2.4 0-4 1.5-4 4v2h-2.1v3.1h2.1V21h3.1v-6.8h2.3l.4-3.1h-2.7v-1.6c0-.85.28-1.3 1.1-1.3z"
        fill="currentColor"
      />
    </svg>
  );
}

export function XIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M5 4.5h3.6l4 5.4 4.6-5.4h2l-5.7 6.6 6.2 8.4h-3.6l-4.4-6-5 6h-2l6.1-7.2z"
        fill="currentColor"
      />
    </svg>
  );
}

export function TikTokIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M15 3v9.8a2.7 2.7 0 1 1-2.2-2.65v-2.2a4.9 4.9 0 1 0 4.2 4.85v-5a6 6 0 0 0 3.5 1.1V6.7A3.9 3.9 0 0 1 17 3z"
        fill="currentColor"
      />
    </svg>
  );
}
