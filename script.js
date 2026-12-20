const menu = document.querySelector(".menu");
const nav = document.querySelector(".site-header nav");

if (menu && nav) {
  menu.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    menu.setAttribute("aria-expanded", open);
  });

  nav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      nav.classList.remove("open");
      menu.setAttribute("aria-expanded", "false");
    });
  });
}

const year = document.getElementById("year");

if (year) {
  year.textContent = new Date().getFullYear();
}

// Keep the first touch in this tab. Never store a full referrer, query string,
// ad click ID, or any of the visitor's form inputs.
function collectLeadContext() {
  const key = "pgc.lead.v1";
  const url = new URL(location.href);
  const page = url.pathname === "/index.html" ? "/" : url.pathname;
  let previous;
  try {
    previous = new URL(document.referrer);
    if (!["http:", "https:"].includes(previous.protocol)) previous = null;
  } catch {
    previous = null;
  }
  const internal = previous && previous.origin === url.origin;
  const referrer = previous && !internal ? previous.hostname : "";
  const params = url.searchParams;
  const tag = name => (params.get(name) || "")
    .replace(/[^a-zA-Z0-9._ -]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  // Report the platform, never the unique identifier.
  const platform = ["gclid", "gbraid", "wbraid"].some(k => params.get(k))
    ? "Google Ads" : params.get("msclkid") ? "Microsoft Ads" : "";
  const current = {
    original_referrer: referrer || "Direct or unavailable",
    landing_page: page,
    campaign_source: tag("utm_source") || platform,
    campaign_medium: tag("utm_medium"),
    campaign_name: tag("utm_campaign")
  };

  let visit = current;
  try {
    const old = JSON.parse(sessionStorage.getItem(key) || "null");
    const navigation = performance.getEntriesByType("navigation")[0]?.type;
    const repeat = navigation === "reload" || navigation === "back_forward";
    const tagged = current.campaign_source || current.campaign_medium || current.campaign_name;
    if (old && (repeat || internal || (!referrer && !tagged)) &&
        Object.keys(current).every(k => typeof old[k] === "string")) {
      visit = old;
    }
    sessionStorage.setItem(key, JSON.stringify(visit));
  } catch {
    // Blocked storage or a damaged record must never stop an inquiry.
  }

  // A city or artist page can link directly to the shared homepage form.
  const inquiryPage = internal && url.hash === "#contact"
    ? previous.pathname : page;

  // Keep the original subject and recipient. Visitors can edit or remove the
  // source line in their email client before sending.
  const campaign = [visit.campaign_source, visit.campaign_medium, visit.campaign_name]
    .filter(Boolean).join(" / ");
  const note = [
    "From " + page,
    visit.landing_page !== page && "First page " + visit.landing_page,
    "Referral " + visit.original_referrer,
    campaign && "Campaign " + campaign
  ].filter(Boolean).join(" · ");
  document.querySelectorAll('a[href^="mailto:paintedgatecreative@gmail.com"]').forEach(link => {
    const mail = new URL(link.href);
    const body = mail.searchParams.get("body") || "";
    mail.searchParams.set("body", body + "\r\n\r\n—\r\n" + note);
    // Mail clients expect percent-encoded spaces rather than form-style pluses.
    link.href = mail.href.replace(/\+/g, "%20");
  });

  return { ...visit, inquiry_page: inquiryPage, form_page: page };
}

let leadContext = {};
try {
  leadContext = collectLeadContext();
} catch {
  // The contact form must still work if attribution is unavailable.
}

const projectForm = document.getElementById("project-form");
const formStatus = document.getElementById("form-status");

if (projectForm && formStatus) {
  projectForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const submitButton = projectForm.querySelector('button[type="submit"]');
    const formData = new FormData(projectForm);

    formStatus.textContent = "Sending your inquiry…";
    formStatus.classList.remove("is-error", "is-success");

    if (submitButton) {
      submitButton.disabled = true;
    }

    try {
      const keyResponse = await fetch("/api/contact-key");
      const keyData = await keyResponse.json().catch(() => ({}));

      if (!keyResponse.ok || !keyData.accessKey) {
        throw new Error(
          keyData.error || "The contact form is not configured."
        );
      }

      const payload = {
        access_key: keyData.accessKey,
        subject: `New website inquiry from ${String(formData.get("name") || "").trim()}`,
        from_name: "Painted Gate Creative Website",
        name: String(formData.get("name") || "").trim(),
        email: String(formData.get("email") || "").trim(),
        website: String(formData.get("website") || "").trim() || "Not provided",
        referral_source: String(formData.get("referral_source") || "").trim() || "Not provided",
        ...leadContext,
        project: String(formData.get("project") || "").trim(),
        message: String(formData.get("message") || "").trim(),
      };

      const response = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || data.success === false) {
        throw new Error(
          data.message || "The message could not be sent. Please try again."
        );
      }

      projectForm.reset();

      formStatus.textContent =
        "Thank you. Your inquiry has been sent — I'll be in touch soon.";

      formStatus.classList.add("is-success");
    } catch (error) {
      formStatus.textContent =
        error.message || "Something went wrong. Please try again.";

      formStatus.classList.add("is-error");
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
      }
    }
  });
}
