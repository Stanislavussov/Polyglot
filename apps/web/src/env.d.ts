/// <reference types="astro/client" />

interface TelegramLoginUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number;
  hash: string;
}

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
}

interface GoogleIdentity {
  accounts: {
    oauth2: {
      initTokenClient(options: {
        client_id: string;
        scope: string;
        callback: (response: GoogleTokenResponse) => void;
        error_callback?: (error: { type: string }) => void;
      }): { requestAccessToken(): void };
    };
  };
}

interface Window {
  google?: GoogleIdentity;
  Telegram?: {
    Login: {
      auth(
        options: { bot_id: number; request_access?: "write"; lang?: string },
        callback: (user: TelegramLoginUser | false) => void,
      ): void;
    };
  };
}
