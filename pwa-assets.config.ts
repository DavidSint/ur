import {
  defineConfig,
  minimal2023Preset as preset,
} from "@vite-pwa/assets-generator/config";

export default defineConfig({
  headLinkOptions: {
    preset: "2023",
  },
  preset: {
    ...preset,
    maskable: {
      sizes: [192, 512],
      padding: 0.25,
      resizeOptions: {
        background: "#4b2421",
      },
    },
    apple: {
      sizes: [180],
      padding: 0.15,
      resizeOptions: {
        background: "#4b2421",
      },
    },
  },
  images: ["public/favicon.svg"],
});
