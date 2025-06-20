#!/bin/sh

echo "⏳ Waiting for MongoDB to be ready..."
until mongosh --host mongo --eval "db.adminCommand('ping')" > /dev/null 2>&1; do
  sleep 2
done

echo "✅ MongoDB is up. Initiating replica set..."

mongosh --host mongo <<EOF
rs.initiate({
  _id: "rs0",
  members: [{ _id: 0, host: "mongo:27017" }]
})
EOF

echo "✅ Replica set initiated."
