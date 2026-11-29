FROM mcr.microsoft.com/devcontainers/typescript-node:1-22-bookworm

# Install PostgreSQL client & essential build tools inside the isolated container
RUN apt-get update && export DEBIAN_FRONTEND=noninteractive \
    && apt-get -y install --no-install-recommends \
       postgresql-client \
       curl \
       git \
       nano \
       build-essential \
    && apt-get clean -y && rm -rf /var/lib/apt/lists/*

# Ensure the 'node' user has full passwordless sudo inside this isolated container
# so the AI IDE (Antigravity/Cursor/VS Code) can install any package safely
RUN echo "node ALL=(ALL) NOPASSWD:ALL" > /etc/sudoers.d/node-nopasswd \
    && chmod 0440 /etc/sudoers.d/node-nopasswd

WORKDIR /workspace
