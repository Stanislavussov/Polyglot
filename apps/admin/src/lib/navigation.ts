import {
  Activity,
  BookOpen,
  Bot,
  ChartColumn,
  Coins,
  Compass,
  Filter,
  GalleryVerticalEnd,
  Gamepad2,
  Gauge,
  Gift,
  House,
  Layers,
  type LucideIcon,
  MailCheck,
  Megaphone,
  MessageSquareWarning,
  ScanSearch,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Users,
} from "lucide-vue-next";

export interface PanelPage {
  href: string;
  /** The same words in the menu, in the page's heading, on the browser tab and in the search. */
  name: string;
  about: string;
  icon: LucideIcon;
  /** What the owner may call it in Russian; searched, never shown. */
  keywords: string;
}

export interface PanelSection {
  name: string;
  about: string;
  pages: readonly PanelPage[];
}

export const OVERVIEW: PanelPage = {
  href: "/",
  name: "Overview",
  about: "The main numbers, what needs a look, and where everything is",
  icon: House,
  keywords: "обзор главная сводка дашборд",
};

/** The panel's map: the menu, the headings, the overview and the search are all made from it. */
export const SECTIONS: readonly PanelSection[] = [
  {
    name: "People",
    about: "Who they are, what they may use, what they write to us",
    pages: [
      {
        href: "/users",
        name: "Users",
        about: "Roles, plans and personal access, and test accounts",
        icon: Users,
        keywords: "пользователи люди роли доступ тестовые аккаунты",
      },
      {
        href: "/reported-issues",
        name: "Reports",
        about: "Bug reports and suggestions people sent",
        icon: MessageSquareWarning,
        keywords: "жалобы отзывы сообщения об ошибках баги предложения",
      },
      {
        href: "/promo-codes",
        name: "Promo codes",
        about:
          "Links that open paid features, or a whole plan, for a while. The days count for each person from their own activation",
        icon: Gift,
        keywords: "промокоды подарок ссылка",
      },
    ],
  },
  {
    name: "Features and plans",
    about: "What people can do, and what each plan includes",
    pages: [
      {
        href: "/feature-list",
        name: "All features",
        about: "Everything a person can do: what it is, whether it is on, and which plan it starts with",
        icon: SlidersHorizontal,
        keywords: "все фичи функции возможности включить выключить",
      },
      {
        href: "/rate-limits",
        name: "Plans and limits",
        about: "What each plan costs and how much it includes",
        icon: Gauge,
        keywords: "тарифы планы лимиты цены подписка кредиты",
      },
    ],
  },
  {
    name: "Statistics",
    about: "What people do, and what it costs",
    pages: [
      {
        href: "/features",
        name: "Feature use",
        about: "How much each feature is used, and what its AI calls cost",
        icon: ChartColumn,
        keywords: "использование фич статистика популярность",
      },
      {
        href: "/practice",
        name: "Games and modes",
        about: "How far people get in each one, and the words and mistakes that stop them",
        icon: Gamepad2,
        keywords: "игры режимы статистика ошибки в словах",
      },
      {
        href: "/product-metrics",
        name: "Sales funnel",
        about: "How far new people get, what opens the price list, and who pays",
        icon: Filter,
        keywords: "воронка онбординг покупки оплата метрики команды",
      },
      {
        href: "/request-stats",
        name: "Who spends what",
        about: "What each person's AI calls cost, on what, and how much of their limits is used",
        icon: Coins,
        keywords: "расходы траты стоимость запросы кто сколько тратит",
      },
      {
        href: "/notifications",
        name: "Notifications sent",
        about: "Every message the bot sent first, kept for 90 days",
        icon: MailCheck,
        keywords: "уведомления отправленные рассылка доставка",
      },
      {
        href: "/dictionary-lookups",
        name: "Dictionary lookups",
        about: "Which words were looked for in our word database, and which were found there",
        icon: ScanSearch,
        keywords: "поиск в словаре найденные слова",
      },
    ],
  },
  {
    name: "Content",
    about: "What people read and choose from",
    pages: [
      {
        href: "/study-content",
        name: "Grammar lessons",
        about:
          "Hide takes a topic or one question from learners at once. A hidden question gives its place to a spare one. A new version of the text shows again",
        icon: BookOpen,
        keywords: "уроки грамматики темы вопросы скрыть",
      },
      {
        href: "/release-notes",
        name: "Release notes",
        about: "What is waiting to be told to people. Edit the wording, then send it to admins and testers",
        icon: Megaphone,
        keywords: "новости обновления что нового релиз",
      },
      {
        href: "/onboarding-demo-cards",
        name: "Welcome cards",
        about: "The example cards new people see on their first screen. A card is shown only once it is approved here",
        icon: GalleryVerticalEnd,
        keywords: "демо карточки онбординг первый экран одобрить",
      },
      {
        href: "/word-picker",
        name: "Word pick topics",
        about: "The topics offered in Word picks, and what the model is told to look for in each",
        icon: Sparkles,
        keywords: "подбор слов темы промпт",
      },
      {
        href: "/presets",
        name: "Translation presets",
        about: "Saved sets of the fields a translation card is made of. Nothing in the product uses them today",
        icon: Layers,
        keywords: "пресеты перевода шаблоны поля",
      },
    ],
  },
  {
    name: "AI and system",
    about: "How it all runs",
    pages: [
      {
        href: "/ai-models",
        name: "AI models",
        about: "Which model serves each plan, and the models there are to choose from",
        icon: Bot,
        keywords: "модели ии нейросети",
      },
      {
        href: "/ai-health",
        name: "AI speed and key",
        about: "How fast the models answer, and how long the OpenRouter key is valid",
        icon: Activity,
        keywords: "скорость ии задержка ключ время ответа",
      },
      {
        href: "/settings",
        name: "Settings",
        about: "The numbers and switches the product works by",
        icon: Settings,
        keywords: "настройки параметры",
      },
      {
        href: "/architecture",
        name: "Architecture",
        about: "Generated reports on the code, the database, logs and quality",
        icon: Compass,
        keywords: "архитектура база данных схема отчёты",
      },
    ],
  },
];

/** What stays under the thumb on a phone, beside the search and the whole menu. The labels are short to fit five in a row. */
export const PHONE_TABS: readonly { page: PanelPage; label: string }[] = [
  { page: OVERVIEW, label: "Overview" },
  { page: pageAt("/users"), label: "Users" },
  { page: pageAt("/feature-list"), label: "Features" },
];

function pageAt(href: string): PanelPage {
  const place = placeOf(href);
  if (!place) throw new Error(`No page at ${href} in the panel's map`);
  return place.page;
}

export function placeOf(path: string): { page: PanelPage; section: PanelSection | null } | null {
  const href = path.length > 1 ? path.replace(/\/+$/, "") : path;
  if (href === OVERVIEW.href) return { page: OVERVIEW, section: null };
  for (const section of SECTIONS) {
    const page = section.pages.find((candidate) => candidate.href === href);
    if (page) return { page, section };
  }
  return null;
}
