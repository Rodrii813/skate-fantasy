/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // El cliente de Scores se genera en scores/generated/client: hay que
    // incluirlo (con su motor) en las funciones serverless de /scores.
    outputFileTracingIncludes: {
      "/scores/**/*": ["./scores/generated/client/**/*"],
    },
  },
};

module.exports = nextConfig;
