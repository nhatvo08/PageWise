/**
 * Curated catalog of verified official XML libraries from `jgraph/drawio-libs`
 * (`https://github.com/jgraph/drawio-libs/tree/main/libs`).
 * Every path is verified live (200 OK) and fetched on demand via `/api/notes/drawio-stencils`.
 */

export interface DrawioGithubStencilPackMeta {
  id: string;
  /** Relative path under `jgraph/drawio-libs/main/libs/` */
  path: string;
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
  group: "general" | "engineering" | "it_network" | "ui_mockup" | "process";
}

export const DRAWIO_GITHUB_STENCIL_CATALOG: readonly DrawioGithubStencilPackMeta[] = [
  {
    id: "drawio-kubernetes",
    path: "kubernetes.xml",
    labelVi: "Draw.io Kubernetes (K8s)",
    labelEn: "Draw.io Kubernetes",
    descVi: "39 biểu tượng chuẩn Kubernetes: Pod, Service, Ingress, Deployment, StatefulSet...",
    descEn: "39 official Kubernetes architecture icons (Pod, Service, Ingress, Deployment...)",
    group: "it_network",
  },
  {
    id: "drawio-osa-mono",
    path: "osa-icons-mono.xml",
    labelVi: "Draw.io Kiến trúc & Bảo mật (OSA)",
    labelEn: "Draw.io Security & Architecture (OSA)",
    descVi: "79 biểu tượng đơn sắc (tự đổi màu theo Fill/Stroke) cho sơ đồ mạng, server, bảo mật",
    descEn: "79 monochrome (styleable) security, server, cloud, and network icons",
    group: "it_network",
  },
  {
    id: "drawio-chart-icons",
    path: "chart-icons.xml",
    labelVi: "Draw.io Biểu đồ & Phân tích",
    labelEn: "Draw.io Charts & Analytics",
    descVi: "36 biểu tượng đồ thị, dashboard, phân tích dữ liệu & báo cáo",
    descEn: "36 chart, graph, analytics, and dashboard icons",
    group: "process",
  },
  {
    id: "drawio-hero-icons",
    path: "hero-icons.xml",
    labelVi: "Draw.io Heroicons (UI / App)",
    labelEn: "Draw.io Heroicons (UI)",
    descVi: "Bộ biểu tượng UI/UX sắc nét cho wireframe, app flow và sơ đồ sản phẩm",
    descEn: "Crisp vector UI/UX icons for wireframes, app flows, and product specs",
    group: "ui_mockup",
  },
  {
    id: "drawio-windows10",
    path: "windows-10-icons.xml",
    labelVi: "Draw.io Hệ thống & Thiết bị (Win10)",
    labelEn: "Draw.io System & Devices",
    descVi: "100 biểu tượng thiết bị, hệ thống, tệp tin và giao diện chuẩn",
    descEn: "100 clean system, device, file, and interface icons",
    group: "ui_mockup",
  },
  {
    id: "drawio-flat-color",
    path: "flat-color-icons.xml",
    labelVi: "Draw.io Biểu tượng phẳng (Flat)",
    labelEn: "Draw.io Flat Icons",
    descVi: "Kho biểu tượng đa ngành cho bài giảng, quy trình, kinh doanh & kỹ thuật",
    descEn: "Multi-domain flat icons for lessons, workflows, business & engineering",
    group: "general",
  },
  {
    id: "drawio-delivery",
    path: "delivery-icons.xml",
    labelVi: "Draw.io Chuỗi cung ứng & Vận hành",
    labelEn: "Draw.io Logistics & Delivery",
    descVi: "35 biểu tượng kho vận, giao nhận, quy trình đặt hàng & vận chuyển",
    descEn: "35 supply chain, shipping, order fulfillment & operations icons",
    group: "process",
  },
  {
    id: "drawio-gesture",
    path: "gesture-icons.xml",
    labelVi: "Draw.io Thao tác cảm ứng (UX)",
    labelEn: "Draw.io Touch Gestures",
    descVi: "100 biểu tượng cử chỉ chạm, vuốt, zoom cho tài liệu UX & hướng dẫn",
    descEn: "100 tap, swipe, pinch, and gesture icons for UX flows & guides",
    group: "ui_mockup",
  },
  {
    id: "drawio-maki",
    path: "maki.xml",
    labelVi: "Draw.io Địa điểm & Bản đồ (Maki)",
    labelEn: "Draw.io Map & POI (Maki)",
    descVi: "Biểu tượng bản đồ, địa điểm, hạ tầng đô thị & du lịch sắc nét",
    descEn: "Clean vector map, urban infrastructure, and point-of-interest icons",
    group: "general",
  },
  {
    id: "drawio-voyage",
    path: "voyage-icons.xml",
    labelVi: "Draw.io Du lịch & Học tập (Voyage)",
    labelEn: "Draw.io Travel & Planning",
    descVi: "40 biểu tượng hành trình, kế hoạch, lộ trình học tập & sự kiện",
    descEn: "40 journey, roadmap, travel, and event planning icons",
    group: "general",
  },
];

export const DRAWIO_STENCIL_PATH_RE = /^[a-z0-9][a-z0-9/_-]{0,100}\.xml$/i;
