package com.finsight.app.data.entities

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
    tableName = "transactions",
    indices = [
        Index(value = ["date"]),
        Index(value = ["category"]),
        Index(value = ["type"]),
        Index(value = ["account_id"])
    ]
)
data class TransactionEntity(
    @PrimaryKey
    val id: String,                              // UUID

    val amount: Double,

    val type: String,                            // credit | debit | transfer

    val category: String,                        // one of 15 categories

    val merchant: String,

    @ColumnInfo(name = "merchant_raw")
    val merchantRaw: String = "",               // raw SMS merchant text

    val description: String = "",

    val date: String,                            // YYYY-MM-DD

    val source: String = "manual",              // manual | sms

    @ColumnInfo(name = "enrichment_status")
    val enrichmentStatus: String = "skipped",   // pending | enriched | failed | skipped

    @ColumnInfo(name = "llm_confidence")
    val llmConfidence: Double = 0.0,

    val notes: String = "",

    @ColumnInfo(name = "account_id")
    val accountId: String? = null,

    @ColumnInfo(name = "created_at")
    val createdAt: Long = System.currentTimeMillis(),

    @ColumnInfo(name = "updated_at")
    val updatedAt: Long = System.currentTimeMillis()
)
