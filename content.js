// ─────────────────────────────────────────────────────────────
//  Everything personal on the iPod lives in this file.
//  Edit the text, save, refresh. Nothing else needs touching.
// ─────────────────────────────────────────────────────────────
window.PORTFOLIO = {
  name: "Nitin",

  // Lines engraved on the metal back (Home > Turn Over).
  engraving: ["Nitin", "Portfolio, 2026"],

  about: {
    photo: "", // e.g. "images/me.jpg"
    text: [
      "Write two or three sentences here about who you are and what you make.",
      "Then a second paragraph: what you're working on now, and what kind of work you'd like to be asked about.",
    ],
  },

  // `image` is optional: any picture, shown on the iPod's screen. Without one you get a drawn cover.
  // `url` is optional: pressing the centre button on the project opens it.
  projects: [
    { title: "Project One",   year: "2026", role: "Your role", image: "", url: "",
      text: ["What it is, in one sentence.", "What you did and what happened because of it."] },
    { title: "Project Two",   year: "2025", role: "Your role", image: "", url: "",
      text: ["What it is, in one sentence.", "What you did and what happened because of it."] },
    { title: "Project Three", year: "2025", role: "Your role", image: "", url: "",
      text: ["What it is, in one sentence.", "What you did and what happened because of it."] },
    { title: "Project Four",  year: "2024", role: "Your role", image: "", url: "",
      text: ["What it is, in one sentence.", "What you did and what happened because of it."] },
  ],

  experience: [
    { role: "Job title", place: "Company", dates: "2025 – now", text: ["One or two lines on what you own there."] },
    { role: "Job title", place: "Company", dates: "2023 – 2025", text: ["One or two lines on what you did there."] },
    { role: "Degree",    place: "School",  dates: "2019 – 2023", text: ["Anything worth mentioning."] },
  ],

  // Leave `url` empty until you have the link. Email uses "mailto:you@example.com".
  contact: [
    { label: "Email",    url: "" },
    { label: "GitHub",   url: "" },
    { label: "LinkedIn", url: "" },
    { label: "Résumé",   url: "" },
  ],
};
