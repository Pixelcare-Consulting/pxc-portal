--* Get company details
CREATE OR ALTER FUNCTION dbo.fn_get_company_details()
RETURNS TABLE
AS
RETURN
(
    SELECT      T0.CompnyName                                    AS CompanyName,
                CONCAT(T1.Street, ', ' + NULLIF(T1.ZipCode, ''),
                       ' ' + NULLIF(T1.City, ''))                AS CompanyAddress,
                T0.TaxIdNum                                      AS CompanyTIN,
                T0.Phone2                                        AS CompanyPhone,
                T0.E_Mail                                        AS CompanyEmail
    FROM        OADM T0
    CROSS JOIN  ADM1 T1
)


--* sample query execution
SELECT * FROM fn_get_company_details();