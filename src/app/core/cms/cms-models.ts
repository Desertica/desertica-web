import type { CatalogDestination } from '../catalog/tours';
import type { TourFeature, TourPage } from '../catalog/tour-pages';
import type { AppLocale, Messages } from '../i18n/catalogs';

export type SiteSettings = {
  brandName: string;
  legalYear: number;
  /** Image used for `og:image`; empty when none is set. */
  shareImage: string;
  /** Fill-in image for missing or broken images; empty uses the web's own wireframe. */
  placeholderImage: string;
  email: string;
  phone: string;
  /** Optional second number to call; empty when unused. */
  phone2: string;
  /** Digits only, e.g. `519XXXXXXXXX`. */
  whatsapp: string;
  instagram: string;
  facebook: string;
  tiktok: string;
  youtube: string;
  linkedin: string;
  google: string;
  tripadvisor: string;
  /** Per-network switches: a network shows only when its switch is on and its URL is not empty. */
  showInstagram: boolean;
  showFacebook: boolean;
  showTiktok: boolean;
  showYoutube: boolean;
  showLinkedin: boolean;
  showGoogle: boolean;
  showTripadvisor: boolean;
};

/** CSS custom properties a palette can override, keyed by the CMS field name. */
export const PALETTE_TOKENS = {
  background: '--background',
  foreground: '--foreground',
  card: '--card',
  cardForeground: '--card-foreground',
  popover: '--popover',
  popoverForeground: '--popover-foreground',
  primary: '--primary',
  primaryForeground: '--primary-foreground',
  secondary: '--secondary',
  secondaryForeground: '--secondary-foreground',
  muted: '--muted',
  mutedForeground: '--muted-foreground',
  accent: '--accent',
  accentForeground: '--accent-foreground',
  destructive: '--destructive',
  border: '--border',
  input: '--input',
  ring: '--ring',
  tierra: '--tierra',
  tierraForeground: '--tierra-foreground',
  arena: '--arena',
  arenaForeground: '--arena-foreground',
} as const;

export type PaletteToken = keyof typeof PALETTE_TOKENS;
export type ThemePalette = Partial<Record<PaletteToken, string>>;

export type IntroStyle = {
  enabled: boolean;
  accent: string;
  restScale: number;
  failsafeMs: number;
};

export type ThemeSettings = {
  light: ThemePalette;
  dark: ThemePalette;
  /** Option keys chosen in Strapi; `core/theme/cms-theme.ts` maps them to CSS. */
  radius?: string;
  fontSans?: string;
  fontHeading?: string;
  headerSize?: string;
  intro: Partial<IntroStyle>;
};

/** Party limits, calendar months and deposit live in the booking system (`/public/booking-rules`), not here. */
export type BookingSettings = {
  adultsDefault: number;
  childrenDefault: number;
  currencyCode: string;
  /** Global assurances shown on every tour page, as i18n keys. */
  assurances: readonly TourFeature[];
};

export type FormSettings = {
  nameMin: number;
  nameMax: number;
  emailMax: number;
  messageMax: number;
};

export type CmsNavLink = {
  labelKey: string;
  path: string;
  fragment?: string;
  /** `tours-menu` marks the header item whose dropdown is built from destinations and tours. */
  kind: 'link' | 'tours-menu';
};

export type CmsNavigation = {
  headerLinks: readonly CmsNavLink[];
  footerBrandLinks: readonly CmsNavLink[];
  footerLegalLinks: readonly CmsNavLink[];
  planTrip: { labelKey: string; path: string };
};

export type MediaSlot = {
  image?: string;
  video?: string;
  videoWebm?: string;
  poster?: string;
};

export type LocalizedFields<T> = Partial<Record<AppLocale, T>>;

export type CmsPage = {
  slug: string;
  heroImage?: string;
  i18n: LocalizedFields<{
    title: string;
    lead: string;
    body: string;
    seoTitle: string;
    seoDescription: string;
  }>;
};

/** "Datos prácticos" of a place (restaurant, winery...). Empty strings when not filled. */
export type BlogPractical = {
  place: string;
  price: string;
  hours: string;
  howToGet: string;
  mapUrl: string;
};

/** Blog section. Some slugs (`fun-facts`, `where-to-eat`, `events`, `news`) get their own block on the blog front page. */
export type BlogSection = {
  slug: string;
  order: number;
  i18n: LocalizedFields<{ title: string; description: string }>;
};

export type BlogPost = {
  slug: string;
  publishedDate: string;
  updatedAt?: string;
  /** Agenda only: the day of the event (ISO date). */
  eventDate?: string;
  cover?: string;
  featured: boolean;
  /** Section slug. */
  section?: string;
  /** Slugs of the linked tours. */
  tours: readonly string[];
  author?: { name: string; photo?: string };
  i18n: LocalizedFields<{
    title: string;
    excerpt: string;
    content: string;
    seoDescription: string;
    coverCaption: string;
    /** Did-you-know only: the short figure shown big ("S/ 50"). */
    highlight: string;
    authorRole: string;
    practical?: BlogPractical;
  }>;
};

export type Product = {
  slug: string;
  order: number;
  price?: number;
  featured: boolean;
  image?: string;
  gallery: readonly string[];
  i18n: LocalizedFields<{ title: string; description: string; details: string }>;
};

/** Everything the app reads from Strapi, already mapped. JSON-safe so it travels in TransferState. */
export type CmsSnapshot = {
  destinations: readonly CatalogDestination[];
  tourPages: Readonly<Record<string, TourPage>>;
  site: SiteSettings | null;
  theme: ThemeSettings | null;
  booking: BookingSettings | null;
  forms: FormSettings | null;
  navigation: CmsNavigation | null;
  messages: Readonly<Partial<Record<AppLocale, Messages>>>;
  media: Readonly<Record<string, MediaSlot>>;
  pages: Readonly<Record<string, CmsPage>>;
  posts: readonly BlogPost[];
  blogSections: readonly BlogSection[];
  products: readonly Product[];
};

export type CmsConfig = {
  /** Base URL the server uses to reach Strapi. `null` disables the CMS (static catalog only). */
  url: string | null;
  /** Base URL used to build media links the browser can open. Defaults to `url`. */
  publicUrl: string | null;
  token: string | null;
  cacheTtlMs: number;
  timeoutMs: number;
};
