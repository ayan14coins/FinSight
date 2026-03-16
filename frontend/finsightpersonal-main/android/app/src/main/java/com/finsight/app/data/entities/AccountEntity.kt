package com.finsight.app.data.entities

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
    tableName = "accounts",
    indices = [
        Index(value = ["type"]),
        Index(value = ["account_category"])
    ]
)
data class AccountEntity(
    @PrimaryKey
    val id: String,                              // UUID

    val name: String,

    val type: String,                            // asset | liability

    @ColumnInfo(name = "account_category")
    val accountCategory: String,                 // cash | savings | investment | property | vehicle | loan | credit_card | other

    val balance: Double = 0.0,

    val currency: String = "INR",

    val icon: String = "wallet",

    @ColumnInfo(name = "is_active")
    val isActive: Boolean = true,

    @ColumnInfo(name = "created_at")
    val createdAt: Long = System.currentTimeMillis(),

    @ColumnInfo(name = "updated_at")
    val updatedAt: Long = System.currentTimeMillis()
)
