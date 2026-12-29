import { slashCommandRegistry, type SlashCommandPlugin } from "@/core";

const EPISTEMIC_COMMANDS: readonly SlashCommandPlugin[] = [
  {
    id: "epistemic-critique",
    command: "/critique",
    labelVi: "Phản biện lập luận",
    labelEn: "Critique argument",
    descVi: "Bóc tách Tiền đề → Suy luận → Kết luận, tách Dữ kiện với Suy đoán",
    descEn: "Audit Premises → Inferences → Conclusion and separate Facts from Speculation",
    surfaces: ["reader", "standalone", "course"],
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy đóng vai Đối tác Phản biện Tư duy Độc lập cho lập luận sau: "${arg}". Trình bày tách bạch 4 phần: [Dữ kiện có nguồn], [Suy luận], [Suy đoán chưa kiểm chứng], [Giới hạn hiểu biết], chỉ ra lỗ hổng logic và kết thúc bằng 1 câu hỏi yêu cầu tôi tự giải thích lại.`
        : `Act as an independent Epistemic Thinking Partner critiquing: "${arg}". Explicitly separate [Grounded Facts], [Inferences], [Unverified Speculations], and [Limits of Knowledge], pinpoint reasoning gaps, and close with 1 self-explanation challenge.`,
  },
  {
    id: "epistemic-assumptions",
    command: "/assumptions",
    labelVi: "Chỉ ra giả định ngầm",
    labelEn: "Surface hidden assumptions",
    descVi: "Liệt kê các điều kiện ngầm buộc phải đúng để lập luận đứng vững",
    descEn: "Expose unstated assumptions required for a claim to hold",
    surfaces: ["reader", "standalone", "course"],
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy vạch rõ 3–5 giả định ngầm quan trọng nhất đằng sau nhận định sau: "${arg}". Với mỗi giả định, nêu rõ nếu nó sai thì kết luận thay đổi thế nào, rồi hỏi tôi tự kiểm định giả định yếu nhất.`
        : `Expose the 3–5 most critical hidden assumptions behind: "${arg}". For each assumption, explain what breaks if it is false, then ask me to evaluate the weakest one.`,
  },
  {
    id: "epistemic-steelman",
    command: "/steelman",
    labelVi: "Góc nhìn đối lập (Steelman)",
    labelEn: "Steelman counter-perspective",
    descVi: "Dựng phiên bản mạnh nhất của lập luận đối lập kèm điều kiện biên",
    descEn: "Construct the strongest opposing view and boundary conditions",
    surfaces: ["reader", "standalone", "course"],
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy xây dựng phiên bản phản biện mạnh nhất (Steelman) chống lại quan điểm sau: "${arg}". Chỉ rõ đánh đổi cốt lõi và điều kiện biên khiến quan điểm đối lập vượt trội hơn.`
        : `Construct the strongest possible Steelman counter-argument against: "${arg}". Highlight key trade-offs and boundary conditions where the opposing position wins.`,
  },
  {
    id: "epistemic-contradictions",
    command: "/contradictions",
    labelVi: "Phát hiện mâu thuẫn",
    labelEn: "Detect contradictions",
    descVi: "Kiểm tra mâu thuẫn nội tại và đối chiếu với tài liệu / ghi chú nguồn",
    descEn: "Check internal contradictions and tension with source documents or prior notes",
    surfaces: ["reader", "standalone", "course"],
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy kiểm tra mọi mâu thuẫn logic nội tại hoặc xung đột với tài liệu/ghi chú hiện có trong nhận định sau: "${arg}". Phân biệt rõ mâu thuẫn thật với khác biệt do điều kiện ngữ cảnh.`
        : `Audit "${arg}" for internal logical contradictions or conflicts with existing source documents/notes. Clearly distinguish true contradictions from context-dependent boundary differences.`,
  },
];

let registered = false;

export function ensureEpistemicSlashCommandsRegistered(): void {
  if (registered) return;
  registered = true;
  for (const cmd of EPISTEMIC_COMMANDS) {
    if (!slashCommandRegistry.has(cmd.id)) {
      slashCommandRegistry.register(cmd);
    }
  }
}

ensureEpistemicSlashCommandsRegistered();
