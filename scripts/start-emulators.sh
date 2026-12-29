#!/bin/sh
set -eu

project_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$project_dir"

if [ -x "$project_dir/.tools/java-25/bin/java" ]; then
  JAVA_HOME="$project_dir/.tools/java-25"
  PATH="$JAVA_HOME/bin:$PATH"
  export JAVA_HOME PATH
fi

mkdir -p .firebase/emulator-data
exec npm exec --yes --package=node@22 --package=firebase-tools@14.12.0 -- firebase emulators:start \
  --only auth,firestore,storage \
  --project demo-uan-test \
  --import=.firebase/emulator-data \
  --export-on-exit=.firebase/emulator-data
