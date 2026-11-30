# FindIt — Lost & Found Website

A beginner-friendly full-stack project using HTML, CSS, JavaScript, Node.js, Express and SQLite.

## Features
- Create an account and log in with email/password.
- Post lost or found items with a photo from the phone camera or gallery.
- Browse and search all community listings.
- Ask the community about a missing item.
- Send an ownership claim to the person who posted a found item.
- Listing owner can approve/reject a claim or mark the item as returned.
- Notifications appear in the account's **My activity** area.

## Requirements
Install **Node.js LTS** on your computer: https://nodejs.org/

## Run on Windows
1. Extract `FindIt_Lost_and_Found.zip`.
2. Open the extracted `FindIt_Lost_and_Found` folder.
3. Click the folder address bar, type `cmd`, and press Enter.
4. Run these commands:

   ```bash
   npm install
   npm start
   ```

5. Open this address in Chrome: **http://localhost:3000**

The SQLite database file `findit.db` is created automatically in the project folder. Uploaded photos are saved in `public/uploads`.

## Test the workflow
1. Register account A with one email and post a **Found** item with a photo.
2. Log out and register account B with a different email.
3. Browse the item and click **This may be mine**. Send an ownership claim.
4. Log in as account A. Open **My activity** and review the claim.
5. Choose **Approve**, **Reject**, or **Returned**. The claimant gets an in-site notification.

## Use on a phone / share with everyone
`localhost` works only on the computer running the server. To test on another device connected to the same Wi-Fi, run the server on your computer and open `http://YOUR-COMPUTER-LAN-IP:3000` on the phone. For public access, deploy the Node app to a hosting provider and use a persistent disk/database for SQLite and uploaded images, or migrate to a managed database and object storage.

## Important before public launch
This is a college-project starter, not a production-ready public service. Before publishing publicly:
- Set a long random `SESSION_SECRET` environment variable.
- Use HTTPS and secure session-cookie settings.
- Use a persistent session store (the default in-memory store is for local demos only).
- Add rate limiting, stronger validation, image moderation/scanning, backups and account recovery.
- Do not publish private phone numbers publicly. This demo shows the optional contact number in the listing data only if you extend the UI; arrange safe contact through the platform.
- Meet in a public place and verify ownership before returning an item. Do not post identity documents, home addresses or sensitive personal details.

## Project structure
```text
FindIt_Lost_and_Found/
  server.js
  package.json
  findit.db             (created after first run)
  public/
    index.html
    style.css
    script.js
    uploads/            (uploaded photos)
```
