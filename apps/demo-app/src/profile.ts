import { byId } from "./dom";

const status = byId("profile-status", HTMLParagraphElement);

byId("profile-form", HTMLFormElement).addEventListener("submit", (event) => {
  event.preventDefault();
  const name = byId("display-name", HTMLInputElement).value.trim();
  const asDraft = event.submitter instanceof HTMLButtonElement && event.submitter.value === "draft";
  status.textContent = asDraft ? `Draft saved for ${name}` : `Profile saved for ${name}`;
});

byId("avatar", HTMLInputElement).addEventListener("change", (event) => {
  const input = event.currentTarget;
  if (input instanceof HTMLInputElement && input.files?.length) {
    status.textContent = "Avatar updated";
  }
});
