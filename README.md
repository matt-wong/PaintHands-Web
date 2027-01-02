# PaintHands

A reference board for painters: search Unsplash and Pixabay for reference
images, pin them to a project, and adjust how each one looks.

React and TypeScript, a Hono REST API on Node, Postgres in Docker, and Google
sign-in.

## How it's put together

```mermaid
flowchart LR
    page["<b>Page</b> (src/)<br>React, in the browser"]
    files[("<b>IndexedDB</b><br>saved picture files")]
    api["<b>API</b> (server/)<br>Hono on Node"]
    db[("<b>Postgres</b><br>in Docker")]
    google["Google"]
    sites["Unsplash<br>and Pixabay"]

    page -->|"/api, through Vite"| api
    page <--> files
    api -->|SQL| db
    api -->|sign-in| google
    api -->|search| sites
```

The API holds all the keys, and only returns or changes your own things. Pasted
and Pixabay pictures are saved in the browser that pinned them, so for now they
only show there, even though the pins follow your account.

| Address | What it does |
|---|---|
| `/api/auth/*` | Signs in and out ([Better Auth](https://www.better-auth.com)) |
| `GET /api/search?q=&page=` | Finds images, or random ones without `q` |
| `GET /api/projects` | Lists projects, last opened first |
| `POST /api/projects/:id/open` | Notes that a project was opened |
| `GET /api/projects/:id/pins` | Lists a project's pins |
| `POST /api/projects/:id/pins` | Pins an image |
| `PATCH /api/pins/:id` | Saves a pin's settings |
| `DELETE /api/pins/:id` | Unpins, and says if another pin still uses the picture |

### Database

Deleting a user or project deletes everything under it. Better Auth decides the
columns of the sign-in tables, which also have `created_at` and `updated_at`.

```mermaid
erDiagram
    users ||--o{ sessions : has
    users ||--o{ accounts : has
    users ||--o{ projects : owns
    projects ||--o{ pins : holds

    users {
        uuid id PK
        text name
        text email UK
        boolean email_verified
        text avatar_url
    }
    sessions {
        uuid id PK
        uuid user_id FK
        text token UK
        timestamptz expires_at
        text ip_address
        text user_agent
    }
    accounts {
        uuid id PK
        uuid user_id FK
        text provider_id
        text account_id
        text access_token
        text refresh_token
        text id_token
        timestamptz access_token_expires_at
        timestamptz refresh_token_expires_at
        text scope
        text password "always empty"
    }
    verifications {
        uuid id PK
        text identifier
        text value
        timestamptz expires_at
    }
    projects {
        uuid id PK
        uuid user_id FK
        text name
        timestamptz created_at
        timestamptz last_opened_at
    }
    pins {
        uuid id PK
        uuid project_id FK
        text source_id "e.g. unsplash-abc123"
        text source "Unsplash, Pixabay or Pasted"
        text title
        text creator
        text page_url
        text thumbnail_url
        text url
        boolean has_saved_copy
        smallint brightness "0 to 200"
        smallint contrast "0 to 200"
        smallint saturation "0 to 200"
        smallint hue "-180 to 180"
        timestamptz created_at
    }
```

To change the tables, add a file to `db/migrations/` with a later date in its
name. A new table needs a `GRANT` for `painthands_app`, the API's account.

### Signing in

```mermaid
sequenceDiagram
    participant Page
    participant API
    participant Postgres
    participant Google

    Page->>API: POST /api/auth/sign-in/social
    API->>Postgres: save a one-time check
    API-->>Page: Google's address
    Page->>Google: choose an account
    Google-->>API: /api/auth/callback/google, with a code
    API->>Google: swap the code for name and email
    alt email is in ALLOWED_EMAILS
        API->>Postgres: save user, account and session
        API-->>Page: session cookie
    else
        API-->>Page: error message
    end
```

### Pinning

```mermaid
sequenceDiagram
    participant IndexedDB
    participant Page
    participant API
    participant Postgres
    participant Unsplash

    opt pasted or Pixabay
        Page->>IndexedDB: save the picture
    end
    Page->>API: POST /api/projects/:id/pins
    API->>Postgres: add the pin, if the project is theirs
    API-->>Page: the new pin
    opt Unsplash
        API->>Unsplash: this photo was used
    end
```

### Unpinning

The shaded part is one transaction. Locking the user's row makes two unpins at
once take turns, so exactly one of them sees that the picture is no longer used.

```mermaid
sequenceDiagram
    participant IndexedDB
    participant Page
    participant API
    participant Postgres

    Page->>API: DELETE /api/pins/:id
    rect rgba(120, 160, 180, 0.25)
        API->>Postgres: lock the user's row
        API->>Postgres: delete the pin, if it's theirs
        API->>Postgres: does another of their pins use the picture?
    end
    API-->>Page: whether it's still used
    opt not used, and saved
        Page->>IndexedDB: delete the picture
    end
```

## First-time setup

You need [Node](https://nodejs.org) 22.12 or later and
[Docker Desktop](https://www.docker.com/products/docker-desktop/).

1. Run `npm install`.
2. In the [Google Cloud Console](https://console.cloud.google.com/auth/clients),
   create an OAuth client of type "Web application" with this redirect URI:
   `http://localhost:5173/api/auth/callback/google`. While the app is in
   "Testing", also add each person's email as a test user.
3. Copy `.env.example` to `.env` and fill it in. Git ignores `.env`, so your keys
   are never committed.

## Run it on your computer

With Docker Desktop running:

```sh
npm run dev
```

Then open http://localhost:5173. This starts the database, updates its tables,
and runs the page and the API, reloading as you edit files. Restart it after
changing `.env`.

The database keeps running afterwards. `npm run db:down` stops it and keeps your
pins.

### From any folder

`scripts/painthands.sh` does the same from anywhere, and opens the browser for
you (or just opens it, if PaintHands is already running). To be able to type
`painthands` in any terminal, link it into a folder your terminal looks in:

```sh
ln -s "$PWD/scripts/painthands.sh" ~/.local/bin/painthands
```

## Check for mistakes

```sh
npm test        # tests the API, using a separate database
npm run build   # checks the types and builds the page into dist/
```
