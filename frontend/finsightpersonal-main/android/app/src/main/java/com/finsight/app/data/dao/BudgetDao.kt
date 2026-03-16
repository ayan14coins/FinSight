package com.finsight.app.data.dao

import androidx.room.*
import com.finsight.app.data.entities.BudgetEntity

@Dao
interface BudgetDao {

    @Query("SELECT * FROM budgets WHERE month = :month ORDER BY category ASC")
    suspend fun getByMonth(month: String): List<BudgetEntity>

    @Query("SELECT * FROM budgets ORDER BY month DESC, category ASC")
    suspend fun getAll(): List<BudgetEntity>

    @Query("SELECT * FROM budgets WHERE id = :id")
    suspend fun getById(id: String): BudgetEntity?

    @Query("SELECT * FROM budgets WHERE category = :category AND month = :month")
    suspend fun getByCategoryAndMonth(category: String, month: String): BudgetEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insert(budget: BudgetEntity)

    @Update
    suspend fun update(budget: BudgetEntity)

    @Query("DELETE FROM budgets WHERE id = :id")
    suspend fun deleteById(id: String)
}
