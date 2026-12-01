import { createHandler, StartServer } from '@solidjs/start/server';

export default createHandler(() => (
  <StartServer
    document={({ assets, children, scripts }) => (
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>Wayline — Multi-Modal Travel Intelligence</title>
          <meta
            name="description"
            content="Compare flights, trains, buses, and taxis side by side with multi-objective Pareto optimization and interactive 3D route visualization."
          />
          <meta property="og:title" content="Wayline — Multi-Modal Travel Intelligence" />
          <meta
            property="og:description"
            content="Compare flights, trains, buses, and taxis side by side with multi-objective Pareto optimization and interactive 3D route visualization."
          />
          <meta property="og:type" content="website" />
          <meta name="twitter:card" content="summary_large_image" />
          <link rel="preconnect" href="https://fonts.googleapis.com" />
          <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="" />
          <link
            href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400..700;1,9..40,400..700&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap"
            rel="stylesheet"
          />
          {assets}
        </head>
        <body>
          <div id="app">{children}</div>
          {scripts}
        </body>
      </html>
    )}
  />
));
