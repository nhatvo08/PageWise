import type { CanvasShapeCategory, CanvasShapeMeta } from "./canvas-shape-catalog";

export const CANVAS_SHAPE_CATEGORIES_EXTRA: Array<{
  key: CanvasShapeCategory;
  labelVi: string;
  labelEn: string;
}> = [
  { key: "bpmn", labelVi: "BPMN 2.0", labelEn: "BPMN 2.0" },
  { key: "cloud_devops", labelVi: "Cloud / DevOps / K8s", labelEn: "Cloud / DevOps / K8s" },
  { key: "ui_study", labelVi: "UI & Học tập", labelEn: "UI & Study" },
  { key: "logic_elec", labelVi: "Mạch & Logic", labelEn: "Logic & Circuits" },
  { key: "badges_icons", labelVi: "Biểu tượng & Badge", labelEn: "Badges & Icons" },
];

export const CANVAS_SHAPE_CATALOG_EXTRA: CanvasShapeMeta[] = [
  // BPMN 2.0
  { type: "bpmn_task", labelVi: "BPMN Task", labelEn: "Task", defaultW: 190, defaultH: 96, category: "bpmn", defaultText: "Task" },
  { type: "bpmn_subprocess", labelVi: "BPMN Sub-process", labelEn: "Sub-process", defaultW: 200, defaultH: 105, category: "bpmn", defaultText: "Sub-process" },
  { type: "bpmn_event_start", labelVi: "Sự kiện bắt đầu", labelEn: "Start Event", defaultW: 72, defaultH: 72, category: "bpmn", defaultText: "" },
  { type: "bpmn_event_intermediate", labelVi: "Sự kiện trung gian", labelEn: "Intermediate Event", defaultW: 72, defaultH: 72, category: "bpmn", defaultText: "" },
  { type: "bpmn_event_end", labelVi: "Sự kiện kết thúc", labelEn: "End Event", defaultW: 72, defaultH: 72, category: "bpmn", defaultText: "" },
  { type: "bpmn_gateway_xor", labelVi: "Gateway XOR (×)", labelEn: "XOR Gateway", defaultW: 90, defaultH: 90, category: "bpmn", defaultText: "" },
  { type: "bpmn_gateway_and", labelVi: "Gateway AND (+)", labelEn: "AND Gateway", defaultW: 90, defaultH: 90, category: "bpmn", defaultText: "" },
  { type: "bpmn_gateway_or", labelVi: "Gateway OR (○)", labelEn: "OR Gateway", defaultW: 90, defaultH: 90, category: "bpmn", defaultText: "" },
  { type: "bpmn_data_object", labelVi: "Data Object", labelEn: "Data Object", defaultW: 100, defaultH: 120, category: "bpmn", defaultText: "Data" },

  // Cloud / DevOps / K8s
  { type: "docker", labelVi: "Docker Container", labelEn: "Docker", defaultW: 170, defaultH: 110, category: "cloud_devops", defaultText: "Container" },
  { type: "k8s_pod", labelVi: "K8s Pod", labelEn: "K8s Pod", defaultW: 150, defaultH: 120, category: "cloud_devops", defaultText: "Pod" },
  { type: "k8s_node", labelVi: "K8s Node", labelEn: "K8s Node", defaultW: 165, defaultH: 130, category: "cloud_devops", defaultText: "Node" },
  { type: "k8s_cluster", labelVi: "K8s Cluster", labelEn: "K8s Cluster", defaultW: 260, defaultH: 170, category: "cloud_devops", defaultText: "Cluster" },
  { type: "cdn", labelVi: "CDN / Edge", labelEn: "CDN", defaultW: 165, defaultH: 110, category: "cloud_devops", defaultText: "CDN" },
  { type: "object_storage", labelVi: "Object Storage / S3", labelEn: "Object Storage", defaultW: 155, defaultH: 125, category: "cloud_devops", defaultText: "S3 Bucket" },
  { type: "iam_auth", labelVi: "Auth / IAM", labelEn: "Auth / IAM", defaultW: 160, defaultH: 115, category: "cloud_devops", defaultText: "Auth / IAM" },
  { type: "monitoring", labelVi: "Monitoring / Logs", labelEn: "Monitoring", defaultW: 170, defaultH: 115, category: "cloud_devops", defaultText: "Monitoring" },
  { type: "message_bus", labelVi: "Message Bus", labelEn: "Message Bus", defaultW: 210, defaultH: 88, category: "cloud_devops", defaultText: "Event Bus" },
  { type: "webhook", labelVi: "Webhook", labelEn: "Webhook", defaultW: 155, defaultH: 100, category: "cloud_devops", defaultText: "Webhook" },
  { type: "worker", labelVi: "Background Worker", labelEn: "Worker", defaultW: 175, defaultH: 105, category: "cloud_devops", defaultText: "Worker" },
  { type: "db_replica", labelVi: "DB Replica", labelEn: "DB Replica", defaultW: 155, defaultH: 135, category: "cloud_devops", defaultText: "Read Replica" },

  // UI / Wireframe & Study
  { type: "ui_button", labelVi: "UI Button", labelEn: "Button", defaultW: 140, defaultH: 48, category: "ui_study", defaultText: "Button" },
  { type: "ui_input", labelVi: "UI Input Field", labelEn: "Input Field", defaultW: 210, defaultH: 48, category: "ui_study", defaultText: "Search..." },
  { type: "ui_card", labelVi: "UI Card / Modal", labelEn: "Card / Modal", defaultW: 230, defaultH: 160, category: "ui_study", defaultText: "Card Title" },
  { type: "ui_navbar", labelVi: "UI Navbar", labelEn: "Navbar", defaultW: 360, defaultH: 52, category: "ui_study", defaultText: "Logo   Home   Docs" },
  { type: "ui_tabs", labelVi: "UI Tabs", labelEn: "Tabs", defaultW: 280, defaultH: 130, category: "ui_study", defaultText: "Tab 1" },
  { type: "ui_sidebar", labelVi: "UI Sidebar", labelEn: "Sidebar", defaultW: 150, defaultH: 260, category: "ui_study", defaultText: "Menu" },
  { type: "ui_frame_phone", labelVi: "Khung Điện thoại", labelEn: "Phone Frame", defaultW: 160, defaultH: 290, category: "ui_study", defaultText: "" },
  { type: "ui_frame_desktop", labelVi: "Khung Máy tính", labelEn: "Desktop Frame", defaultW: 320, defaultH: 200, category: "ui_study", defaultText: "" },
  { type: "study_checklist", labelVi: "Thẻ Checklist", labelEn: "Checklist Card", defaultW: 210, defaultH: 140, category: "ui_study", defaultText: "- [ ] Mục 1\n- [ ] Mục 2" },
  { type: "study_comparison", labelVi: "So sánh 2 cột", labelEn: "2-Col Compare", defaultW: 290, defaultH: 150, category: "ui_study", defaultText: "A  |  B" },
  { type: "study_timeline", labelVi: "Mốc Timeline", labelEn: "Timeline Node", defaultW: 200, defaultH: 76, category: "ui_study", defaultText: "2026 — Mốc 1" },
  { type: "venn_circle", labelVi: "Vòng tròn Venn", labelEn: "Venn Circle", defaultW: 170, defaultH: 170, category: "ui_study", defaultText: "Set A", defaultStyle: { opacity: 0.72 } },
  { type: "bracket_left", labelVi: "Ngoặc nhọn {", labelEn: "Curly Brace", defaultW: 54, defaultH: 180, category: "ui_study", defaultText: "" },

  // Logic / Electrical
  { type: "logic_and", labelVi: "Cổng AND", labelEn: "AND Gate", defaultW: 120, defaultH: 80, category: "logic_elec", defaultText: "AND" },
  { type: "logic_or", labelVi: "Cổng OR", labelEn: "OR Gate", defaultW: 120, defaultH: 80, category: "logic_elec", defaultText: "OR" },
  { type: "logic_not", labelVi: "Cổng NOT", labelEn: "NOT Gate", defaultW: 110, defaultH: 76, category: "logic_elec", defaultText: "" },
  { type: "logic_xor", labelVi: "Cổng XOR", labelEn: "XOR Gate", defaultW: 125, defaultH: 80, category: "logic_elec", defaultText: "XOR" },
  { type: "logic_nand", labelVi: "Cổng NAND", labelEn: "NAND Gate", defaultW: 125, defaultH: 80, category: "logic_elec", defaultText: "NAND" },
  { type: "logic_nor", labelVi: "Cổng NOR", labelEn: "NOR Gate", defaultW: 125, defaultH: 80, category: "logic_elec", defaultText: "NOR" },
  { type: "elec_switch", labelVi: "Công tắc (Switch)", labelEn: "Switch", defaultW: 120, defaultH: 60, category: "logic_elec", defaultText: "" },
  { type: "elec_resistor", labelVi: "Điện trở (Resistor)", labelEn: "Resistor", defaultW: 140, defaultH: 56, category: "logic_elec", defaultText: "" },
  { type: "elec_capacitor", labelVi: "Tụ điện (Capacitor)", labelEn: "Capacitor", defaultW: 110, defaultH: 80, category: "logic_elec", defaultText: "" },
  { type: "elec_amp", labelVi: "Khuếch đại (Op-Amp)", labelEn: "Amplifier", defaultW: 130, defaultH: 100, category: "logic_elec", defaultText: "" },

  // Badges / Icons / Callouts
  { type: "speech_bubble", labelVi: "Bong bóng thoại", labelEn: "Speech Bubble", defaultW: 190, defaultH: 115, category: "badges_icons", defaultText: "Note..." },
  { type: "banner", labelVi: "Dải băng (Ribbon)", labelEn: "Banner / Ribbon", defaultW: 220, defaultH: 74, category: "badges_icons", defaultText: "Highlight" },
  { type: "shield", labelVi: "Khiên (Shield)", labelEn: "Shield", defaultW: 120, defaultH: 140, category: "badges_icons", defaultText: "Sec" },
  { type: "lock", labelVi: "Ổ khóa (Lock)", labelEn: "Lock", defaultW: 100, defaultH: 120, category: "badges_icons", defaultText: "" },
  { type: "key_shape", labelVi: "Chìa khóa (Key)", labelEn: "Key", defaultW: 140, defaultH: 80, category: "badges_icons", defaultText: "" },
  { type: "user_group", labelVi: "Nhóm người", labelEn: "User Group", defaultW: 140, defaultH: 115, category: "badges_icons", defaultText: "Team" },
  { type: "gear", labelVi: "Bánh răng (Gear)", labelEn: "Gear", defaultW: 110, defaultH: 110, category: "badges_icons", defaultText: "" },
  { type: "lightning", labelVi: "Tia sét (Action)", labelEn: "Lightning", defaultW: 100, defaultH: 130, category: "badges_icons", defaultText: "" },
  { type: "folder_shape", labelVi: "Thư mục (Folder)", labelEn: "Folder", defaultW: 165, defaultH: 120, category: "badges_icons", defaultText: "Folder" },
  { type: "globe", labelVi: "Quả địa cầu", labelEn: "Globe", defaultW: 115, defaultH: 115, category: "badges_icons", defaultText: "" },
  { type: "trophy", labelVi: "Cúp (Trophy)", labelEn: "Trophy", defaultW: 110, defaultH: 120, category: "badges_icons", defaultText: "" },
  { type: "target", labelVi: "Mục tiêu (Target)", labelEn: "Target", defaultW: 115, defaultH: 115, category: "badges_icons", defaultText: "" },
];
