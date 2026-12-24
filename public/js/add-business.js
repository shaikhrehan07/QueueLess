const addServiceBtn =
    document.getElementById("addServiceBtn");

const servicesContainer =
    document.getElementById("servicesContainer");


// =========================================
// ADD SERVICE
// =========================================

addServiceBtn.addEventListener("click", function () {

    const serviceRow =
        document.createElement("div");

    serviceRow.className = "service-row";

    serviceRow.innerHTML = `

        <div class="service-input">

            <label>
                Service Name
            </label>

            <input
                type="text"
                name="serviceName[]"
                placeholder="e.g. Hair Wash"
                required
            >

        </div>


        <div class="service-input time-input">

            <label>
                Average Time
            </label>

            <input
                type="number"
                name="avgTime[]"
                placeholder="10"
                min="1"
                required
            >

            <span>
                min
            </span>

        </div>


        <button
            type="button"
            class="remove-service-btn"
        >
            ×
        </button>

    `;

    servicesContainer.appendChild(serviceRow);

});


// =========================================
// REMOVE SERVICE
// =========================================

servicesContainer.addEventListener("click", function (event) {

    const removeButton =
        event.target.closest(".remove-service-btn");

    if (!removeButton || removeButton.disabled) {
        return;
    }

    const serviceRows =
        servicesContainer.querySelectorAll(".service-row");

    // ALWAYS KEEP AT LEAST ONE SERVICE

    if (serviceRows.length <= 1) {
        return;
    }

    const serviceRow =
        removeButton.closest(".service-row");

    if (serviceRow) {

        serviceRow.remove();

    }

});