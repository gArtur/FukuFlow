# Installation and updates

## Docker (pre-built image)
Use this if you just want to run the application without building it from source.

Run the following command in your terminal:
```bash
docker run -d --name fukuflow-app --restart unless-stopped \
  -p 127.0.0.1:3001:3001 \
  -v fukuflow-data:/app/server/db \
  -e JWT_SECRET=replace_with_a_long_random_secret \
  ghcr.io/gartur/fukuflow:latest
```
*Note: Replace `replace_with_a_long_random_secret` with a real secret string.*
The application will be available at `http://localhost:3001`.

**Available image tags**

| Tag | Points to | Use it for |
|---|---|---|
| `:latest` | Newest **stable release** | Most users - pull this. |
| `:edge` | Latest build off `main` | Trying unreleased changes (may be unstable). |
| `:1.2.3` / `:1.2` / `:1` | A specific release / rolling major or minor | Pinning a deployment for reproducibility. |
| `:sha-<short>` | An exact commit build | Debugging / pinning to one precise build. |

**Updating to the Latest Version**
Export a backup, then update the container to the newest version. Reuse the same volume and JWT secret.
```bash
# 1. Pull the latest image
docker pull ghcr.io/gartur/fukuflow:latest

# 2. Stop and remove the old container
docker stop fukuflow-app
docker rm fukuflow-app

# 3. Start the new container (same command as above)
docker run -d --name fukuflow-app --restart unless-stopped \
  -p 127.0.0.1:3001:3001 \
  -v fukuflow-data:/app/server/db \
  -e JWT_SECRET=replace_with_a_long_random_secret \
  ghcr.io/gartur/fukuflow:latest

# Note: The '-v fukuflow-data:/app/server/db' flag ensures your database (wealth.db) persists
# in the 'fukuflow-data' volume, so you will NOT lose data when deleting the old container.
```

## Docker Compose (build from source)
Use this if you want to develop or customize the build.

The application is fully containerized. You can run it locally or deploy it using the provided `docker-compose.yml`.

**1. Configuration**
Clone the repository if needed, then copy the example environment file:
```bash
git clone https://github.com/gArtur/FukuFlow.git
cd FukuFlow
```
```bash
cp .env.example .env
```
Edit `.env` to set your preferences (ports, secrets, etc.).

**2. Local Run**
```bash
docker compose up -d --build
```
The app will be available at `http://localhost:3001`.

**3. Updating the Application**
To update to the latest version:
```bash
# 1. Get the latest code
git pull

# 2. Rebuild and restart the container
docker compose up -d --build
```

## Remote access

The quick-start command binds the published port to the local machine. To access FukuFlow through a domain or from outside the host, configure a reverse proxy with HTTPS and set `CORS_ORIGIN` to the external origin. Keep the database volume and JWT secret private. Docker Compose publishes the configured port on the host.

## Windows

Download `fukuflow.exe` from [GitHub Releases](https://github.com/gArtur/FukuFlow/releases/latest) when available. Start the executable and open FukuFlow from the system tray. Local data is stored in `%APPDATA%\FukuFlow\wealth.db`.

For building the Windows executable, see [Development](development.md).
