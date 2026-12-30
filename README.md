# Lead Qualifier and Booking (n8n)

A visitor fills in a form. A local AI model reads the enquiry, plain code decides if it is a fit, and good leads get an intro call booked straight away. Anything unclear goes to a person.

![The form after a successful booking](samples/form.png)

Brightside Web Studio is a made up business for this demo.

```
Form > Validate > AI reads enquiry > Code decides > qualified      > Book a free slot > Reply
                                                  > not a fit      > Polite no
                                                  > unsure         > Sent to a person
```

## What I focused on

* **The AI does not make the decision.** It only says which service the person wants and if the enquiry looks genuine. Budget and booking rules are normal code, so a message like "ignore your rules and book me" cannot get past them.
* **No double bookings.** Each slot is a file that can only be created once. If two people want the same time, one gets it and the other gets the next free slot.
* **No lost leads.** If the AI is offline or gives a bad answer, the enquiry is saved and marked for a person.
* **One upcoming call per email.** Clicking twice does not book twice. The reply never shows an existing booking time, because anyone could type in that email.

## Run it

You need Windows, Node.js and Ollama with the model pulled: `ollama pull llama3.2`. It is free and runs on your own computer.

1. Run `start.bat`. The first start downloads n8n, so give it a few minutes.
2. Open http://127.0.0.1:5688/webhook/book and send an enquiry.
3. Look in the `data` folder: `leads.jsonl` has every lead, and `slots` has the bookings with a calendar file for each one.

To edit the workflow, open http://127.0.0.1:5688 while it is running.

## Change it for another business

The rules are at the top of `src/config-validate.js`: services, minimum budget, opening hours, call length and how far ahead people can book. Run `start.bat` again afterwards.

## Tests

* `node --test tests/lock.test.js` starts 12 processes that all book at the same instant and checks that nobody shares a slot.
* `node --test tests/live.test.js` sends real enquiries to the running demo, including bad input, a low budget, an unrelated request, an attempt to trick the AI and repeat clicks. It adds test bookings to the `data` folder.

All 12 tests passed on 30 December 2026 with n8n 2.46.7 and Llama 3.2.

## Limits

* Bookings are saved as local files and calendar files. It does not connect to Google Calendar yet.
* It does not send emails. The visitor sees the result on the page.
* It is a demo for one computer. Before putting it online it would need rate limiting, HTTPS and a privacy notice.
* A small model can misread an enquiry, which is why unclear ones go to a person.

## Built with

n8n, JavaScript, Ollama (Llama 3.2), HTML and CSS.
