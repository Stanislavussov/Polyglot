/// <reference types="astro/client" />

type TelegramLoginUser = import("./lib/types").TelegramLoginUser;

interface Window {
  Telegram?: {
    Login: {
      auth(
        options: { bot_id: number; request_access?: "write"; lang?: string },
        callback: (user: TelegramLoginUser | false) => void,
      ): void;
    };
  };
}
