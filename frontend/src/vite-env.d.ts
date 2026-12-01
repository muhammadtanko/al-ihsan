/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

// Swiper ships CSS at these subpaths without type declarations.
declare module "swiper/css";
declare module "swiper/css/navigation";
declare module "swiper/css/pagination";
