import os
import json
import time
import redis
from pymongo import MongoClient
from bson.objectid import ObjectId

# Configuration from Environment Variables
REDIS_URI = os.getenv('REDIS_URI', 'redis://localhost:6379')
MONGODB_URI = os.getenv('MONGODB_URI', 'mongodb://localhost:27017/ai_task_manager')
QUEUE_NAME = os.getenv('QUEUE_NAME', 'tasks_queue')

print("🤖 Python Worker starting...")
print(f"🔗 Redis URI: {REDIS_URI}")
print(f"🔗 MongoDB URI: {MONGODB_URI}")
print(f"📦 Queue: {QUEUE_NAME}")

# Connect to Redis
try:
    r = redis.Redis.from_url(REDIS_URI)
    print("✅ Connected to Redis")
except Exception as e:
    print(f"❌ Failed to connect to Redis: {e}")
    exit(1)

# Connect to MongoDB
try:
    client = MongoClient(MONGODB_URI)
    db = client.get_database() # gets database from URI, or default database
    tasks_collection = db['tasks']
    print("✅ Connected to MongoDB")
except Exception as e:
    print(f"❌ Failed to connect to MongoDB: {e}")
    exit(1)

def process_task(task_data):
    task_id = task_data.get('taskId')
    input_text = task_data.get('input', '')
    operation = task_data.get('operation', 'Uppercase').lower()
    
    print(f"⏳ Processing task {task_id} | Operation: {operation}")
    
    # Verify task exists in MongoDB
    try:
        task = tasks_collection.find_one({"_id": ObjectId(task_id)})
    except Exception as e:
        print(f"❌ Invalid ObjectId or database error: {e}")
        return

    if not task:
        print(f"⚠️ Task {task_id} not found in database.")
        return

    # 1. Update task to "running" status
    tasks_collection.update_one(
        {"_id": ObjectId(task_id)},
        {
            "$set": {
                "status": "running",
                "progress": 20,
                "updatedAt": time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
            },
            "$push": {
                "logs": {
                    "$each": [
                        "[INFO] Python worker accepted task from queue.",
                        "[INFO] Status set to RUNNING."
                    ]
                }
            }
        }
    )

    time.sleep(1) # Simulated delay for real-time visual progress

    try:
        # 2. Perform string operation
        result_text = ""
        log_messages = []
        
        log_messages.append(f"[INFO] Initializing operation '{operation.upper()}'.")
        log_messages.append(f"[INFO] Input string: '{input_text}'")

        tasks_collection.update_one(
            {"_id": ObjectId(task_id)},
            {
                "$set": {"progress": 60},
                "$push": {"logs": {"$each": log_messages}}
            }
        )

        time.sleep(1) # Simulated processing delay

        if operation == 'uppercase':
            result_text = input_text.upper()
        elif operation == 'lowercase':
            result_text = input_text.lower()
        elif operation == 'reverse string' or operation == 'reverse':
            result_text = input_text[::-1]
        elif operation == 'word count' or operation == 'wordcount':
            words = input_text.strip().split()
            result_text = str(len(words))
        else:
            raise ValueError(f"Unknown operation: {operation}")

        # 3. Save success results
        tasks_collection.update_one(
            {"_id": ObjectId(task_id)},
            {
                "$set": {
                    "status": "success",
                    "progress": 100,
                    "result": result_text,
                    "updatedAt": time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
                },
                "$push": {
                    "logs": {
                        "$each": [
                            f"[SUCCESS] Operation finished successfully. Output: '{result_text}'",
                            "[INFO] Status set to SUCCESS."
                        ]
                    }
                }
            }
        )
        print(f"✅ Task {task_id} completed successfully.")

    except Exception as e:
        error_msg = f"Error processing task: {str(e)}"
        print(f"❌ {error_msg}")
        
        # Save failure log and status
        tasks_collection.update_one(
            {"_id": ObjectId(task_id)},
            {
                "$set": {
                    "status": "failed",
                    "progress": 100,
                    "updatedAt": time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
                },
                "$push": {
                    "logs": {
                        "$each": [
                            f"[ERROR] {error_msg}",
                            "[INFO] Status set to FAILED."
                        ]
                    }
                }
            }
        )

# Main Listening Loop
while True:
    try:
        # Blocking pop from Redis queue (timeout=5 seconds)
        item = r.brpop(QUEUE_NAME, timeout=5)
        if item:
            queue_name, payload = item
            task_data = json.loads(payload.decode('utf-8'))
            process_task(task_data)
    except redis.exceptions.ConnectionError:
        print("⚠️ Redis disconnected. Retrying connection in 5 seconds...")
        time.sleep(5)
    except Exception as e:
        print(f"⚠️ Worker error: {e}")
        time.sleep(2)
