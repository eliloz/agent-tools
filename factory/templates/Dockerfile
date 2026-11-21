# The project's runner image, from the factory's templates/Dockerfile (agent-tools).
# Add the project's toolchain here (Node is in the base image; add others with apt or their installers).
# Rebuild with 'factory build' after any change.

FROM node:22-bookworm

# Install system dependencies
RUN apt-get update && apt-get install -y \
  git \
  curl \
  jq \
  && rm -rf /var/lib/apt/lists/*

# Build-args for UID/GID alignment: 'factory build' sets these to the
# host user's UID/GID so image-built files and bind-mounted files share
# an owner without runtime chown.
ARG AGENT_UID=1000
ARG AGENT_GID=1000

# Rename the base image's "node" user to "agent" and align UID/GID.
RUN groupmod -o -g $AGENT_GID node && usermod -o -u $AGENT_UID -g $AGENT_GID -d /home/agent -m -l agent node

# Install Pi (run as root, before USER). 'factory build' passes the host's
# Pi version, so factory runs and lab runs use the same Pi. Built without
# it (plain docker build), the image gets the latest Pi.
ARG PI_VERSION=latest
RUN npm install -g @earendil-works/pi-coding-agent@${PI_VERSION}

USER ${AGENT_UID}:${AGENT_GID}

WORKDIR /home/agent

# In worktree sandbox mode, Sandcastle bind-mounts the git worktree at /home/agent/workspace
# and overrides the working directory to /home/agent/workspace at container start.
# Structure your Dockerfile so that /home/agent/workspace can serve as the project root.
ENTRYPOINT ["sleep", "infinity"]
