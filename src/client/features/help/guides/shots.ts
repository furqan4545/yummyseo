// Generated from the guide screenshots: each is a real capture, with
// personal details blurred and the thing to click ringed in orange.

export type GuideShot = {
  src: string;
  width: number;
  height: number;
  alt: string;
};

export const SHOTS = {
  gscApiEnable: {
    src: "/guides/google/search-console-api-enable.webp",
    width: 1400,
    height: 343,
    alt: "The Google Search Console API page in Google Cloud, with the Enable button ringed.",
  },
  analyticsApiEnable: {
    src: "/guides/google/analytics-admin-api-enable.webp",
    width: 1400,
    height: 343,
    alt: "The Google Analytics Admin API page in Google Cloud, with the Enable button ringed.",
  },
  googleBranding: {
    src: "/guides/google/auth-branding.webp",
    width: 1400,
    height: 572,
    alt: "Google Auth Platform, Branding: the App name and User support email fields ringed.",
  },
  googleAudience: {
    src: "/guides/google/auth-audience.webp",
    width: 1400,
    height: 774,
    alt: "Google Auth Platform, Audience: the app is in Testing, with Publish app and Add users ringed.",
  },
  googleClients: {
    src: "/guides/google/auth-clients.webp",
    width: 1400,
    height: 329,
    alt: "Google Auth Platform, Clients: no clients yet, with Create client ringed.",
  },
  googleClientType: {
    src: "/guides/google/client-type.webp",
    width: 1400,
    height: 407,
    alt: "Create OAuth client ID: the Application type list is open, with Web application ringed.",
  },
  googleClientForm: {
    src: "/guides/google/client-form.webp",
    width: 1400,
    height: 813,
    alt: "The filled-in form: Web application named YummySEO, with the two Authorized redirect URIs and the Create button ringed.",
  },
  mapTilesEnable: {
    src: "/guides/google/map-tiles-api-enable.webp",
    width: 1400,
    height: 343,
    alt: "The Map Tiles API page in Google Cloud, with the Enable button ringed.",
  },
  createApiKey: {
    src: "/guides/google/create-api-key.webp",
    width: 1400,
    height: 439,
    alt: "Google Cloud Credentials: the Create credentials menu is open, with API key ringed.",
  },
  dataforseoRegister: {
    src: "/guides/dataforseo/create-account.webp",
    width: 592,
    height: 356,
    alt: "DataForSEO's Create your account form. Either account type starts with $1 of free trial credits.",
  },
  openrouterWelcome: {
    src: "/guides/openrouter/welcome.webp",
    width: 610,
    height: 580,
    alt: "OpenRouter's Welcome screen after signing up, with the Next button ringed.",
  },
  appSeoDataSettings: {
    src: "/guides/app/seo-data-settings.webp",
    width: 1320,
    height: 900,
    alt: "YummySEO Settings, SEO data: the API login and API password fields and Save key ringed, and SEO data ringed in the sidebar.",
  },
  appAgentSetup: {
    src: "/guides/app/agent-setup.webp",
    width: 1320,
    height: 800,
    alt: "YummySEO Agent setup: Copy setup prompt ringed, and Agent setup ringed in the sidebar.",
  },
  appAgentUrl: {
    src: "/guides/app/agent-mcp-url.webp",
    width: 1056,
    height: 140,
    alt: "Connection details on YummySEO's Agent setup page, with the MCP server URL ringed.",
  },
  appIndexNow: {
    src: "/guides/app/project-indexnow.webp",
    width: 1080,
    height: 178,
    alt: "The IndexNow card in Project settings, Integrations. It asks for the project's website first, with General settings ringed.",
  },
  appShopify: {
    src: "/guides/app/project-shopify.webp",
    width: 1080,
    height: 94,
    alt: "The Shopify card in Project settings, Integrations, with Connect ringed.",
  },
  appGscConnect: {
    src: "/guides/app/connect-search-console.webp",
    width: 1080,
    height: 272,
    alt: "Project settings, Integrations: the Google Search Console card says Not connected, with Connect ringed.",
  },
  appGa4Connect: {
    src: "/guides/app/connect-google-analytics.webp",
    width: 1080,
    height: 272,
    alt: "Project settings, Integrations: the Google Analytics card says Not connected, with Connect ringed.",
  },
  googleClientCreated: {
    src: "/guides/google/client-created.webp",
    width: 470,
    height: 612,
    alt: "Google's OAuth client created dialog, with the Client ID and Client secret ringed (blurred here). The secret is shown only this once.",
  },
  appShopifyForm: {
    src: "/guides/app/shopify-form.webp",
    width: 1080,
    height: 460,
    alt: "The Shopify card after Connect: Domain, Signature-Input and Signature fields ringed, and Save signature ringed below them.",
  },
} satisfies Record<string, GuideShot>;
