export default {
  reactStrictMode: true,
  async redirects() {
    return [{ source: "/judge", destination: "/try", permanent: true }];
  },
};
