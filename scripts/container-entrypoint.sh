#!/bin/sh
set -eu
# A newly attached volume is root-owned. Prepare only the model directory,
# then permanently drop privileges before starting either service.
mkdir -p /data/models
chown node:node /data/models
chmod 700 /data/models
exec gosu node "$@"
