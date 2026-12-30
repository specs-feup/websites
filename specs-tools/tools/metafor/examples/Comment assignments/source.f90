program matrix
    implicit none
    integer, parameter :: n = 100
    integer :: i, j
    real :: a(n, n)

    do i = 1, n
        do j = 1, n
            a(i, j) = i + j
        end do
    end do

    print *, sum(a)
end program matrix
