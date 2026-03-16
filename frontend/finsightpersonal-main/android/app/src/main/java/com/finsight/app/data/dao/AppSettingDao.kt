package com.finsight.app.data.dao

import androidx.room.*
import com.finsight.app.data.entities.AppSettingEntity

@Dao
interface AppSettingDao {

    @Query("SELECT value FROM app_settings WHERE `key` = :key")
    suspend fun getValue(key: String): String?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun set(setting: AppSettingEntity)

    @Query("DELETE FROM app_settings WHERE `key` = :key")
    suspend fun delete(key: String)

    @Query("SELECT * FROM app_settings")
    suspend fun getAll(): List<AppSettingEntity>
}
