const queuePage = document.getElementById("queuePage");

const myToken = Number(queuePage.dataset.token);
const queueId = Number(queuePage.dataset.queueId);


// SELECT HTML ELEMENTS

const currentTokenElement =
    document.getElementById("currentToken");

const peopleAheadElement =
    document.getElementById("peopleAhead");

const estimatedWaitElement =
    document.getElementById("estimatedWait");

const message = document.getElementById("queueMessage");

const heading = document.getElementById("pageHeading");

const liveBadge = document.getElementById("liveBadge");

const liveUpdate = document.getElementById("liveUpdate");

const tokenNote = document.getElementById("tokenNote");

const backButton = document.getElementById("backButton");


// TRACK POLLING STATUS

let finished = false;
let previousStatus = null;


// UPDATE QUEUE STATUS

async function updateQueueStatus() {

    if (finished) {
        return;
    }

    try {

        const response = await fetch(
            `/api/queue/${queueId}/${myToken}`,
            {
                cache: "no-store"
            }
        );


        // CHECK LOGIN SESSION

        if (response.redirected) {

            finished = true;

            window.location.href = response.url;

            return;

        }


        // CHECK API RESPONSE

        if (!response.ok) {

            if (
                response.status === 404 ||
                response.status === 403
            ) {

                finished = true;

            }

            throw new Error(
                "API error: " + response.status
            );

        }

        const data = await response.json();


        // VALIDATE TOKEN STATUS

        const validStatuses = [

            "waiting",
            "servicing",
            "completed",
            "skipped",
            "cancelled"

        ];

        if (!validStatuses.includes(data.tokenStatus)) {

            throw new Error(
                "Unknown token status: " + data.tokenStatus
            );

        }


        // UPDATE QUEUE STATISTICS

        currentTokenElement.textContent =
            data.currentToken == null
                ? "—"
                : "#" + data.currentToken;

        peopleAheadElement.textContent =
            Number(data.peopleAhead);

        estimatedWaitElement.innerHTML =
            Number(data.estimatedWait) +
            " <small>min</small>";


        // LIVE UPDATE MESSAGE

        liveUpdate.innerHTML = `

            <span class="live-dot"></span>

            Live updates active

            <span>
                • Updates every 5 seconds
            </span>

        `;


        // REMOVE OLD STATUS CLASSES

        message.classList.remove(

            "your-turn",
            "token-completed",
            "token-skipped",
            "token-cancelled"

        );

        liveBadge.classList.remove(

            "completed-badge",
            "skipped-badge",
            "cancelled-badge"

        );


        // =================================
        // STATUS 1: WAITING
        // =================================

        if (data.tokenStatus === "waiting") {

            heading.textContent =
                "You're in the queue!";

            liveBadge.textContent =
                "● LIVE QUEUE";

            tokenNote.textContent =
                "Please keep this page open";

            if (Number(data.peopleAhead) === 0) {

                message.innerHTML = `

                    <strong>
                        🔔 YOU'RE NEXT!
                    </strong>

                    <span>
                        Please stay ready.
                        Your turn is coming up.
                    </span>

                `;

            } else {

                message.innerHTML = `

                    <strong>
                        You're all set!
                    </strong>

                    <span>
                        We'll keep your queue status
                        updated automatically.
                    </span>

                `;

            }

        }


        // =================================
        // STATUS 2: SERVICING
        // =================================

        else if (data.tokenStatus === "servicing") {

            heading.textContent =
                "It's your turn!";

            liveBadge.textContent =
                "● NOW SERVING YOU";

            tokenNote.textContent =
                "Please proceed to the service counter";

            message.innerHTML = `

                <strong>
                    🎉 CONGRATULATIONS!
                    IT'S YOUR TURN!
                </strong>

                <span>
                    Please proceed to the
                    service counter now.
                </span>

            `;

            message.classList.add("your-turn");


            // VIBRATION NOTIFICATION

            if (
                previousStatus !== "servicing" &&
                typeof navigator.vibrate === "function"
            ) {

                navigator.vibrate([200, 100, 200]);

            }

        }


        // =================================
        // STATUS 3: COMPLETED
        // =================================

        else if (data.tokenStatus === "completed") {

            heading.textContent =
                "Service Completed!";

            message.innerHTML = `

                <strong>
                    ✓ SERVICE COMPLETED SUCCESSFULLY
                </strong>

                <span>
                    Thank you for using QueueLess.
                    We hope to see you again!
                </span>

            `;

            message.classList.add("token-completed");

            liveBadge.textContent =
                "✓ COMPLETED";

            liveBadge.classList.add("completed-badge");

            tokenNote.textContent =
                "Your service is completed";

            liveUpdate.textContent =
                "Queue tracking completed";

            backButton.textContent =
                "Explore Services Again →";

            finished = true;

        }


        // =================================
        // STATUS 4: SKIPPED
        // =================================

        else if (data.tokenStatus === "skipped") {

            heading.textContent =
                "Your Token Was Skipped";

            message.innerHTML = `

                <strong>
                    ⚠ YOUR TOKEN WAS SKIPPED
                </strong>

                <span>
                    You can join the queue again
                    to receive a new token.
                </span>

            `;

            message.classList.add("token-skipped");

            liveBadge.textContent =
                "TOKEN SKIPPED";

            liveBadge.classList.add("skipped-badge");

            tokenNote.textContent =
                "This token is no longer active";

            liveUpdate.textContent =
                "Queue tracking ended";

            backButton.textContent =
                "Explore Services Again →";

            finished = true;

        }


        // =================================
        // STATUS 5: CANCELLED
        // =================================

        else if (data.tokenStatus === "cancelled") {

            heading.textContent =
                "Token Cancelled";

            liveBadge.textContent =
                "✕ CANCELLED";

            liveBadge.classList.add("cancelled-badge");

            tokenNote.textContent =
                "This token is no longer active";


            // RESET QUEUE STATISTICS

            currentTokenElement.textContent = "—";

            peopleAheadElement.textContent = "—";

            estimatedWaitElement.innerHTML =
                "0 <small>min</small>";


            // CANCELLATION MESSAGE

            message.innerHTML = `

                <strong>
                    ✕ YOUR TOKEN HAS BEEN CANCELLED
                </strong>

                <span>
                    You have successfully left the queue.
                    You can join again whenever you want.
                </span>

            `;

            message.classList.add("token-cancelled");


            // STOP LIVE TRACKING

            liveUpdate.textContent =
                "Live tracking stopped.";

            backButton.textContent =
                "Explore Services Again →";

            finished = true;

        }


        // SAVE PREVIOUS STATUS

        previousStatus = data.tokenStatus;

    }


    // =================================
    // ERROR HANDLING
    // =================================

    catch (error) {

        console.error("Queue update error:", error);

        if (finished) {

            heading.textContent =
                "Token Unavailable";

            liveBadge.textContent =
                "UNAVAILABLE";

            tokenNote.textContent =
                "Unable to access this token";

            currentTokenElement.textContent = "—";

            peopleAheadElement.textContent = "—";

            estimatedWaitElement.textContent = "—";

            message.classList.remove(

                "your-turn",
                "token-completed",
                "token-skipped",
                "token-cancelled"

            );

            message.innerHTML = `

                <strong>
                    Unable to access this token
                </strong>

                <span>
                    Please return to the home page.
                </span>

            `;

            liveUpdate.textContent =
                "Token unavailable or access denied.";

        } else {

            liveUpdate.textContent =
                "Unable to update status. Retrying...";

        }

    }


    // =================================
    // CHECK AGAIN AFTER 5 SECONDS
    // =================================

    finally {

        if (!finished) {

            setTimeout(updateQueueStatus, 5000);

        }

    }

}


// START LIVE UPDATES

updateQueueStatus();