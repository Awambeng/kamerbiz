document.addEventListener("DOMContentLoaded", () => {
  // Keep the language picker above the card on login, reset and registration pages.
  const locale = document
    .getElementById("login-select-toggle")
    ?.closest(".pf-v5-c-login__main-header-utilities");
  const login = document.querySelector(".pf-v5-c-login");
  if (locale && login) {
    const header = document.createElement("header");
    header.className = "kb-auth-header";
    header.append(locale);
    login.prepend(header);
  }

  const form = document.getElementById("kc-register-form");
  if (!form) return;

  const group = (name) =>
    form.querySelector(`input[name="${name}"]`)?.closest(".pf-v5-c-form__group");
  const lastName = group("lastName");
  const password = group("password");
  const confirmation = group("password-confirm");
  if (
    lastName?.parentElement === form &&
    password?.parentElement === form &&
    confirmation?.parentElement === form
  ) {
    lastName.after(password, confirmation);
  }
});