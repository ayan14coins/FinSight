package com.finsight.app.data.dao

import androidx.room.*
import com.finsight.app.data.entities.TransactionEntity

@Dao
interface TransactionDao {

    @Query("SELECT * FROM transactions ORDER BY date DESC, created_at DESC LIMIT :limit")
    suspend fun getAll(limit: Int = 5000): List<TransactionEntity>

    @Query("SELECT * FROM transactions WHERE id = :id")
    suspend fun getById(id: String): TransactionEntity?

    @Query("SELECT * FROM transactions WHERE date BETWEEN :start AND :end ORDER BY date DESC")
    suspend fun getByDateRange(start: String, end: String): List<TransactionEntity>

    @Query("SELECT * FROM transactions WHERE category = :category ORDER BY date DESC")
    suspend fun getByCategory(category: String): List<TransactionEntity>

    @Query("SELECT * FROM transactions WHERE account_id = :accountId ORDER BY date DESC")
    suspend fun getByAccountId(accountId: String): List<TransactionEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insert(transaction: TransactionEntity)

    @Update
    suspend fun update(transaction: TransactionEntity)

    @Query("DELETE FROM transactions WHERE id = :id")
    suspend fun deleteById(id: String)

    @Query("SELECT COUNT(*) FROM transactions")
    suspend fun count(): Int

    @Query("""
        SELECT SUM(CASE WHEN type = 'credit' THEN amount ELSE 0 END) -
               SUM(CASE WHEN type = 'debit' THEN amount ELSE 0 END)
        FROM transactions
    """)
    suspend fun getNetBalance(): Double?
}
