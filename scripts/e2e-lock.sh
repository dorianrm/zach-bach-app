#!/bin/sh
# One lock per Mac for everything that uses the shared local stacks and ports 3020 and 3021
# (npm run e2e, npm run e2e:hosted, npm run db:start). Sourced by scripts/e2e.sh and
# scripts/db-start.sh. Every worktree uses the same path, so two sessions never overlap.
#
# mkdir is atomic: only one process can create the folder. The folder holds the owner's PID,
# worktree and start time. A lock whose PID is dead is stale and is taken over. /tmp is
# fixed (TMPDIR can differ per session) and is emptied on reboot.

E2E_LOCK_DIR=/tmp/zach-bach-app-e2e.lock

# $1 = what takes the lock, for the message. Fails fast if another live process holds it.
e2e_lock() {
  while ! mkdir "$E2E_LOCK_DIR" 2>/dev/null; do
    pid=$(cat "$E2E_LOCK_DIR/pid" 2>/dev/null)
    if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
      echo "Another e2e run or db:start is using the local stacks. Wait for it to finish, then run again." >&2
      echo "  PID $pid, $(cat "$E2E_LOCK_DIR/what" 2>/dev/null), started $(cat "$E2E_LOCK_DIR/started" 2>/dev/null)" >&2
      echo "  Worktree: $(cat "$E2E_LOCK_DIR/worktree" 2>/dev/null)" >&2
      exit 1
    fi
    # No PID yet means the owner is between mkdir and writing it. Wait a moment, then look again.
    if [ -z "$pid" ]; then sleep 1; pid=$(cat "$E2E_LOCK_DIR/pid" 2>/dev/null); fi
    if [ -z "$pid" ] || ! kill -0 "$pid" 2>/dev/null; then
      echo "Removing a stale e2e lock (PID ${pid:-unknown} is not running)." >&2
      rm -rf "$E2E_LOCK_DIR"
    fi
  done
  echo "$1" > "$E2E_LOCK_DIR/what"
  pwd > "$E2E_LOCK_DIR/worktree"
  date '+%Y-%m-%d %H:%M:%S' > "$E2E_LOCK_DIR/started"
  echo $$ > "$E2E_LOCK_DIR/pid"
  # Released on any exit. INT, TERM and HUP (Ctrl-C, kill, closed terminal) exit through it.
  # A kill -9 skips the trap, and the next run removes the lock because the PID is dead.
  trap 'rm -rf "$E2E_LOCK_DIR"' EXIT
  trap 'exit 130' INT TERM HUP
  export E2E_LOCK_DIR
  E2E_LOCK_PID=$$
  export E2E_LOCK_PID
}
