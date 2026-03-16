package com.finsight.app.data.entities

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "sms_queue")
data class SmsQueueEntity(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0,

    val sender: String,

    val body: String,

    @ColumnInfo(name = "received_at")
    val receivedAt: Long,

    val status: String = "pending",            // pending | processed | failed | ignored

    @ColumnInfo(name = "transaction_id")
    val transactionId: String? = null,          // FK to transactions.id once processed

    @ColumnInfo(name = "created_at")
    val createdAt: Long = System.currentTimeMillis()
)
