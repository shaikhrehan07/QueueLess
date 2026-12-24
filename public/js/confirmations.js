// =========================================
// FORM CONFIRMATION HANDLER
// =========================================

document.addEventListener("submit", function (event) {

    const form = event.target;

    if (!(form instanceof HTMLFormElement)) {
        return;
    }

    const confirmationMessage =
        form.dataset.confirm;

    if (!confirmationMessage) {
        return;
    }

    const confirmed =
        window.confirm(confirmationMessage);

    if (!confirmed) {

        event.preventDefault();

    }

});