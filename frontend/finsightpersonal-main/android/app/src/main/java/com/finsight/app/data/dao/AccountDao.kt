package com.finsight.app.data.dao

import androidx.room.*
import com.finsight.app.data.entities.AccountEntity

@Dao
interface AccountDao {

    @Query("SELECT * FROM accounts WHERE is_active = 1 ORDER BY name ASC")
    suspend fun getActive(): List<AccountEntity>

    @Query("SELECT * FROM accounts ORDER BY name ASC")
    suspend fun getAll(): List<AccountEntity>

    @Query("SELECT * FROM accounts WHERE id = :id")
    suspend fun getById(id: String): AccountEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insert(account: AccountEntity)

    @Update
    suspend fun update(account: AccountEntity)

    @Query("DELETE FROM accounts WHERE id = :id")
    suspend fun deleteById(id: String)

    @Query("""
        SELECT COALESCE(
            (SELECT SUM(balance) FROM accounts WHERE type = 'asset' AND is_active = 1), 0
        ) - COALESCE(
            (SELECT SUM(balance) FROM accounts WHERE type = 'liability' AND is_active = 1), 0
        )
    """)
    suspend fun getNetWorth(): Double
}
