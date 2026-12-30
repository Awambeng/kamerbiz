document.addEventListener("DOMContentLoaded", () => {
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