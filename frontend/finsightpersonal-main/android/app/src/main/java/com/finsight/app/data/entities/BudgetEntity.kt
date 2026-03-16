package com.finsight.app.data.entities

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
    tableName = "budgets",
    indices = [
        Index(value = ["month"]),
        Index(value = ["category", "month"], unique = true)
    ]
)
data class BudgetEntity(
    @PrimaryKey
    val id: String,                   // UUID

    val category: String,             // one of 12 budgetable categories

    val amount: Double,               // monthly limit

    val month: String,                // YYYY-MM

    @ColumnInfo(name = "created_at")
    val createdAt: Long = System.currentTimeMillis(),

    @ColumnInfo(name = "updated_at")
    val updatedAt: Long = System.currentTimeMillis()
)
