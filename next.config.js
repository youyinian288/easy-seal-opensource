/** @type {import('next').NextConfig} */
const nextConfig = {
  // Cloudflare Workers Static Assets：构建产物输出到 out/
  output: "export",
  webpack: (config, { isServer }) => {
    // 处理PDF.js的服务器端渲染问题
    if (isServer) {
      config.externals = [...(config.externals || []), "canvas"];
    }

    // 忽略PDF.js的canvas依赖
    config.resolve.fallback = {
      ...config.resolve.fallback,
      canvas: false,
    };

    if (!isServer && config.optimization?.splitChunks) {
      const splitChunks = config.optimization.splitChunks;
      splitChunks.cacheGroups = {
        ...(splitChunks.cacheGroups || {}),
        // Deduplicate chrome translations (~11 KB) across layout/header/footer/not-found
        chromeI18n: {
          test: /[\\/]src[\\/]lib[\\/]chrome-translations\.ts$/,
          name: "chrome-i18n",
          chunks: "all",
          enforce: true,
          priority: 40,
        },
        // Keep each locale dictionary in its own isolated chunk
        localeDicts: {
          test: /[\\/]src[\\/]locales[\\/](zh-CN|zh-TW|ja|ko|en|de|fr)[\\/]common\.json$/,
          name(module) {
            const match = /[\\/]src[\\/]locales[\\/](zh-CN|zh-TW|ja|ko|en|de|fr)[\\/]common\.json$/.exec(
              module.resource || "",
            );
            return match ? `locale-dict-${match[1]}` : false;
          },
          chunks: "all",
          enforce: true,
          priority: 40,
        },
      };
    }

    return config;
  },
};

module.exports = nextConfig;
